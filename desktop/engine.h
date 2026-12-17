#pragma once
#include <thread>
#include <mutex>
#include <memory>
#include <cstring>
#include <vector>

// The embedded, single-origin view may pass one job to our fixed local worker.
// No argument supplied by the page is used as a path, URL or command line.
namespace Engine {
using std::string;
constexpr UINT ResultMessage=WM_APP+37;
constexpr size_t MaxSize=75u*1024u*1024u;
static unsigned long generation=0;
static HANDLE process=nullptr;
static std::thread worker;
static std::mutex guard;
struct Event {unsigned long id; std::wstring json;};
static std::wstring wide(const string& utf8){
    const int n=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,utf8.c_str(),-1,nullptr,0);
    if(n<=1)return L"";
    std::wstring s(n,L'\0');
    MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,utf8.c_str(),-1,s.data(),n);
    s.resize(n-1);return s;
}
static void post(HWND win,unsigned long id,const std::wstring& json){
    auto event=new Event{id,json};
    if(!PostMessageW(win,ResultMessage,0,reinterpret_cast<LPARAM>(event)))delete event;
}
static void finish(HANDLE h){
    std::lock_guard<std::mutex> lock(guard);
    if(process==h)process=nullptr;
    CloseHandle(h);
}
static void stop(){
    ++generation;
    {
      std::lock_guard<std::mutex> lock(guard);
      if(process && WaitForSingleObject(process,0)==WAIT_TIMEOUT) TerminateProcess(process,ERROR_CANCELLED);
    }
    if(worker.joinable())worker.join();
}
static void drain(HWND win){
    stop();
    MSG msg;
    while(PeekMessageW(&msg,win,ResultMessage,ResultMessage,PM_REMOVE))delete reinterpret_cast<Event*>(msg.lParam);
}
static void run(HWND win,unsigned long id,HANDLE task,HANDLE in,HANDLE out,string packet){
    size_t sent=0;
    while(sent<packet.size()){
        DWORD n=0;
        const DWORD count=static_cast<DWORD>(std::min<size_t>(65536,packet.size()-sent));
        if(!WriteFile(in,packet.data()+sent,count,&n,nullptr)||!n)break;
        sent+=n;
    }
    SecureZeroMemory(packet.data(),packet.size());string().swap(packet);CloseHandle(in);
    char bytes[16384];DWORD n=0;
    bool terminal=false;
    string buffer;
    while(ReadFile(out,bytes,sizeof(bytes),&n,nullptr)&&n>0){
        buffer.append(bytes,n);
        if(buffer.size()>8*1024*1024){
            TerminateProcess(task,ERROR_BAD_LENGTH);break;
        }
        for(;;){
            auto p=buffer.find('\n');if(p==string::npos)break;
            auto s=buffer.substr(0,p);
            buffer.erase(0,p+1);
            if(s.rfind("{\"type\":",0)!=0)continue;
            if(s.rfind("{\"type\":\"done\"",0)==0 || s.rfind("{\"type\":\"error\"",0)==0)terminal=true;
            const auto payload=wide(s);
            if(!payload.empty())post(win,id,payload);
        }
    }
    CloseHandle(out);
    if(WaitForSingleObject(task,4000)==WAIT_TIMEOUT)TerminateProcess(task,1);
    finish(task);
    if(!terminal)post(win,id,LR"({"type":"error","message":"分析引擎意外停止。请完整解压程序和 Engine 文件夹，检查电脑内存，或切换处理方式。","code":"process"})");
}
static std::wstring directory(){
    wchar_t name[32768]{};DWORD len=GetModuleFileNameW(nullptr,name,32768);
    if(!len||len>=32768)return L"";
    std::wstring full(name,len);
    return full.substr(0,full.find_last_of(L"\\/"))+L"\\Engine";
}
static void start(HWND win,LPCWSTR request){
    stop();const auto id=generation;
    auto error=[&](const wchar_t *json){post(win,id,json);};
    const int count=WideCharToMultiByte(CP_UTF8,0,request,-1,nullptr,0,nullptr,nullptr);
    if(count<=1||static_cast<size_t>(count)>MaxSize){
        error(LR"({"type":"error","message":"音频太长，请先截取 15 分钟以内的片段。","code":"oversize"})");return;
    }
    const auto folder=directory();
    auto exe=folder+L"\\python.exe";
    if(folder.empty() || GetFileAttributesW(exe.c_str())==INVALID_FILE_ATTRIBUTES ||
       GetFileAttributesW((folder+L"\\worker.pyc").c_str())==INVALID_FILE_ATTRIBUTES){
        error(LR"({"type":"error","message":"找不到配套引擎。请将整个压缩包解压，让 Engine 文件夹和Gedeng.exe 放在一起。","code":"missing"})");return;
    }
    SECURITY_ATTRIBUTES sa{sizeof(sa),nullptr,TRUE};
    HANDLE readIn=nullptr,writeIn=nullptr,readOut=nullptr,writeOut=nullptr;
    HANDLE err=CreateFileW(L"NUL",GENERIC_WRITE,FILE_SHARE_WRITE|FILE_SHARE_READ,&sa,OPEN_EXISTING,0,nullptr);
    PROCESS_INFORMATION proc{};
    STARTUPINFOEXW si{};si.StartupInfo.cb=sizeof(si);
    si.StartupInfo.dwFlags=STARTF_USESTDHANDLES|STARTF_USESHOWWINDOW;
    si.StartupInfo.wShowWindow=SW_HIDE;
    std::wstring command=L"\""+exe+L"\" -I -B -u worker.pyc";
    SIZE_T size=0;
    InitializeProcThreadAttributeList(nullptr,1,0,&size);
    std::vector<BYTE> memory(size);
    si.lpAttributeList=reinterpret_cast<LPPROC_THREAD_ATTRIBUTE_LIST>(memory.data());
    BOOL init=InitializeProcThreadAttributeList(si.lpAttributeList,1,0,&size);
    BOOL started=FALSE;
    if(init && err!=INVALID_HANDLE_VALUE && CreatePipe(&readIn,&writeIn,&sa,0) && CreatePipe(&readOut,&writeOut,&sa,0)
       && SetHandleInformation(writeIn,HANDLE_FLAG_INHERIT,0) && SetHandleInformation(readOut,HANDLE_FLAG_INHERIT,0)){
       si.StartupInfo.hStdInput=readIn;si.StartupInfo.hStdOutput=writeOut;si.StartupInfo.hStdError=err;
       HANDLE inherit[]={readIn,writeOut,err};
       if(UpdateProcThreadAttribute(si.lpAttributeList,0,PROC_THREAD_ATTRIBUTE_HANDLE_LIST,inherit,sizeof(inherit),nullptr,nullptr)){
           started=CreateProcessW(exe.c_str(),command.data(),nullptr,nullptr,TRUE,
                   CREATE_NO_WINDOW|EXTENDED_STARTUPINFO_PRESENT|BELOW_NORMAL_PRIORITY_CLASS,nullptr,folder.c_str(),&si.StartupInfo,&proc);
       }
    }
    if(init)DeleteProcThreadAttributeList(si.lpAttributeList);
    if(readIn)CloseHandle(readIn);
    if(writeOut)CloseHandle(writeOut);
    if(err!=INVALID_HANDLE_VALUE)CloseHandle(err);
    if(!started){
        if(writeIn)CloseHandle(writeIn);if(readOut)CloseHandle(readOut);
        error(LR"({"type":"error","message":"无法启动音频分析引擎，请确认完整解压后运行。","code":"start"})");return;
    }
    CloseHandle(proc.hThread);process=proc.hProcess;
    string data(static_cast<size_t>(count),'\0');
    WideCharToMultiByte(CP_UTF8,0,request,-1,data.data(),count,nullptr,nullptr);
    data.back()='\n';
    worker=std::thread(run,win,id,proc.hProcess,writeIn,readOut,std::move(data));
}
}
