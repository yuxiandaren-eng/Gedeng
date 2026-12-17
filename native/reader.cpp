// GeDeng local tutor. No external commands or network calls.
#include <algorithm>
#include <cstdint>
#include <cstring>
#include <cmath>
#include <intrin.h>
#include <memory>
#include <string>
#include <vector>
#include "llama.h"
namespace {
constexpr uint32_t context_limit=4096;
struct Reader {
 llama_model * model=nullptr;
 llama_context * ctx=nullptr;
 const llama_vocab * vocab=nullptr;
 std::vector<llama_token> prefix;
 ~Reader(){
   if(ctx)llama_free(ctx);
   if(model)llama_model_free(model);
   llama_backend_free();
 }
};
using Progress = void(__cdecl *)(int);
static void quiet(ggml_log_level, const char *, void *) {}
}
#define EXPORT extern "C" __declspec(dllexport)
// Compiled without /arch:AVX2. The actual CPU backend is in another object file.
EXPORT int gd_reader_supported() noexcept {
 int f[4]{};
 __cpuid(f,0);
 if(f[0]<7)return 0;
 __cpuidex(f,7,0);
 return ((f[1]&(1<<5)) && (f[1]&(1<<8))) ? 1 : 0;
}
EXPORT void * gd_reader_open(int threads) noexcept {
 try {
   if(!gd_reader_supported())return nullptr;
   std::unique_ptr<Reader> r(new Reader());
   llama_log_set(quiet,nullptr);
   llama_backend_init();
   auto opts=llama_model_default_params();
   opts.n_gpu_layers=0;
   opts.load_mode=LLAMA_LOAD_MODE_MMAP;
   r->model=llama_model_load_from_file("Models/Qwen3-4B-Q4_K_M.gguf",opts);
   if(!r->model)return nullptr;
   r->vocab=llama_model_get_vocab(r->model);
   auto cfg=llama_context_default_params();
   cfg.n_threads=cfg.n_threads_batch=std::max(1,std::min(threads,10));
   cfg.n_ctx=context_limit;cfg.n_batch=1024;cfg.n_ubatch=256;
   r->ctx=llama_init_from_model(r->model,cfg);
   if(!r->ctx)return nullptr;
   return r.release();
 } catch(...) {return nullptr;}
}
EXPORT void gd_reader_close(void * raw) noexcept {delete static_cast<Reader*>(raw);}
EXPORT int gd_reader_go(void * raw,const char * prompt,const char * grammar,char * output,int cap,int count,Progress progress) noexcept {
 if(!raw||!prompt||!grammar||!output||cap<10||count<1||count>=2000)return -1;
 try {
   auto& r=*static_cast<Reader*>(raw);
   std::vector<llama_token> ids(context_limit);
   int n=llama_tokenize(r.vocab,prompt,static_cast<int>(strlen(prompt)),ids.data(),context_limit,false,true);
   if(n<=0||uint32_t(n+count)>=context_limit)return -2;
   // Reuse only the exact initial tokens of the previous prompt in this job.
   // Never include the generated reply or the last prompt token.
   auto memory=llama_get_memory(r.ctx);
   int skip=0;
   while(skip<n-1&&skip<int(r.prefix.size())&&r.prefix[skip]==ids[skip])++skip;
   if(skip==0 || !llama_memory_seq_rm(memory,0,skip,-1)){
     skip=0; llama_memory_clear(memory,false);
   }
   r.prefix.clear();
   using Sampler=std::unique_ptr<llama_sampler,decltype(&llama_sampler_free)>;
   Sampler sampler(llama_sampler_chain_init(llama_sampler_chain_default_params()),llama_sampler_free);
   if(!sampler)return -3;
   auto rule=llama_sampler_init_grammar(r.vocab,grammar,"root");
   if(!rule)return -3;
   llama_sampler_chain_add(sampler.get(),rule);
   llama_sampler_chain_add(sampler.get(),llama_sampler_init_greedy());
   for(int start=skip;start<n;start+=512){
     int m=std::min(512,n-start);
     auto batch=llama_batch_get_one(ids.data()+start,m);
     if(llama_decode(r.ctx,batch)!=0)return -4;
   }
   r.prefix.assign(ids.begin(),ids.begin()+n);
   int used=0;
   const int vocab_size=llama_vocab_n_tokens(r.vocab);
   for(int i=0;i<count;i++){
     // A greedy token that already satisfies the grammar is also the exact
     // constrained argmax. Avoid checking every vocabulary piece in this case.
     const float * logits=llama_get_logits_ith(r.ctx,-1);
     if(!logits)return -5;
     auto token=static_cast<llama_token>(std::max_element(logits,logits+vocab_size)-logits);
     llama_token_data probe{token,logits[token],0};
     llama_token_data_array one{&probe,1,-1,false};
     llama_sampler_apply(rule,&one);
     if(one.size==1&&std::isfinite(probe.logit))llama_sampler_accept(sampler.get(),token);
     else token=llama_sampler_sample(sampler.get(),r.ctx,-1);
     if(token<0)return -5;
     if(llama_vocab_is_eog(r.vocab,token))break;
     char part[1024];
     int len=llama_token_to_piece(r.vocab,token,part,sizeof(part),0,false);
     if(len<0||used+len>=cap)return -6;
     memcpy(output+used,part,len);used+=len;
     if(progress&&i%10==0)progress(i);
     if(used>1&&output[used-1]=='}'&&output[used-2]==']')break;
     auto batch=llama_batch_get_one(&token,1);
     if(llama_decode(r.ctx,batch)!=0)return -4;
   }
   output[used]=0;
   return used;
 }catch(...){return -9;}
}
