#define NOMINMAX
#define WIN32_LEAN_AND_MEAN
#define UNICODE
#define _UNICODE
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <dwmapi.h>
#include <wrl.h>
#include <algorithm>
#include <string>
#include <cwchar>
#include <WebView2.h>
#include "engine.h"
#include "library.h"

using Microsoft::WRL::ComPtr;
using Microsoft::WRL::Callback;
using std::wstring;

static const wchar_t kClass[] = L"GeDeng.Community.Window.2";
static const wchar_t kTitle[] = L"歌灯 2.2.1-dev  ·  非官方构建";
static const wchar_t kIndex[] = L"https://gedeng.localhost/index.html";
static const wchar_t kSupport[] = L"https://developer.microsoft.com/zh-cn/microsoft-edge/webview2/";
static const wchar_t kHeaders[] =
    L"Content-Type: text/html; charset=utf-8\r\n"
    L"Cache-Control: no-store\r\n"
    L"X-Content-Type-Options: nosniff\r\n"
    L"Content-Security-Policy: default-src 'none'; base-uri 'none'; "
    L"frame-ancestors 'none'; object-src 'none'; form-action 'none'; "
    L"media-src blob: data:; img-src data: blob:; style-src 'unsafe-inline'; "
    L"script-src 'unsafe-inline'; font-src data:; connect-src 'none'\r\n";

static HWND host = nullptr;
static bool ready = false, closing = false;
static HBRUSH backdrop;
static ComPtr<ICoreWebView2Environment> environment;
static ComPtr<ICoreWebView2Controller> controller;
static ComPtr<ICoreWebView2> view;
static const BYTE* payload = nullptr;
static DWORD payloadSize = 0;
static constexpr UINT kHostError = WM_APP+1;
static constexpr UINT kHostReady = WM_APP+2;
static wstring profile;

static void fail(HRESULT hr, const wchar_t *stage) {
    if (host && !closing) PostMessageW(host,kHostError,static_cast<WPARAM>(hr),reinterpret_cast<LPARAM>(stage));
}
static void resize() {
    if(!host || !controller) return;
    RECT r{}; GetClientRect(host,&r);
    if(r.bottom>0 && r.right>0) controller->put_Bounds(r);
}
static HRESULT serve(ICoreWebView2*, ICoreWebView2WebResourceRequestedEventArgs* args) {
    if(!environment || closing) return S_OK;
    ComPtr<ICoreWebView2WebResourceRequest> req;
    if (FAILED(args->get_Request(&req)) || !req) return E_FAIL;
    LPWSTR uri = nullptr;
    if (FAILED(req->get_Uri(&uri))) return E_FAIL;
    bool home = uri && wcscmp(uri,kIndex)==0;
    CoTaskMemFree(uri);
    ComPtr<ICoreWebView2WebResourceResponse> response;
    ComPtr<IStream> stream;
    if(home) {
        stream.Attach(SHCreateMemStream(payload,payloadSize));
        if(!stream) return E_OUTOFMEMORY;
    }
    HRESULT result=environment->CreateWebResourceResponse(stream.Get(),home?200:404,
            home?L"OK":L"Not Found",home?kHeaders:L"Cache-Control: no-store\r\n",&response);
    return FAILED(result)? result: args->put_Response(response.Get());
}
static void openCitation(const wstring& url) {
    if(url.size()>1800 || url.rfind(L"https://",0)!=0)return;
    for(auto c:url) if(c<33 || c>126 || c==L'\\' || c==L'"' || c==L'<' || c==L'>')return;
    const auto name=url.substr(8,url.find_first_of(L"/?#",8)-8);
    const auto dot=name.rfind(L'.');
    if(name.size()>253 || dot==wstring::npos || dot<1 || dot+2>=name.size() || name.front()==L'.'
       || name.find(L"..")!=wstring::npos || name.find(L".localhost")!=wstring::npos || name.find(L".local")!=wstring::npos)return;
    for(size_t i=0;i<name.size();++i){
        const auto c=name[i];
        if((c>=L'a'&&c<=L'z')||(c>=L'A'&&c<=L'Z'))continue;
        if(i>dot || !((c>=L'0'&&c<=L'9')||c==L'-'||c==L'.'))return;
    }
    const wstring prompt=L"在默认浏览器打开来自 "+name+L" 的外部资料？\n\n"+url.substr(0,250)+(url.size()>250?L"…":L"");
    if(MessageBoxW(host,prompt.c_str(),kTitle,MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2)==IDYES)
        ShellExecuteW(host,L"open",url.c_str(),nullptr,nullptr,SW_SHOWNORMAL);
}
static HRESULT setup(ICoreWebView2Controller *ct) {
    controller=ct;
    HRESULT hr=ct->get_CoreWebView2(&view);
    if(FAILED(hr)||!view) return FAILED(hr)?hr:E_FAIL;
    ct->put_IsVisible(FALSE);
    ComPtr<ICoreWebView2Controller2> c2;
    if(SUCCEEDED(ct->QueryInterface(IID_PPV_ARGS(&c2)))) c2->put_DefaultBackgroundColor({255,12,14,29});
    ComPtr<ICoreWebView2Controller4> c4;
    if(SUCCEEDED(ct->QueryInterface(IID_PPV_ARGS(&c4)))) c4->put_AllowExternalDrop(TRUE);
    ComPtr<ICoreWebView2Settings> settings;
    if(SUCCEEDED(view->get_Settings(&settings)) && settings) {
        settings->put_IsStatusBarEnabled(FALSE);
        settings->put_AreDevToolsEnabled(FALSE);
        settings->put_AreHostObjectsAllowed(FALSE);
        settings->put_IsWebMessageEnabled(TRUE);
        settings->put_IsZoomControlEnabled(TRUE);
        ComPtr<ICoreWebView2Settings4> s4;
        if(SUCCEEDED(settings.As(&s4))) {
            s4->put_IsGeneralAutofillEnabled(FALSE);
            s4->put_IsPasswordAutosaveEnabled(FALSE);
        }
    }
    resize();
    EventRegistrationToken token{};
    hr=view->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
      [](ICoreWebView2*,ICoreWebView2NavigationStartingEventArgs* a)->HRESULT {
        LPWSTR uri=nullptr;
        a->get_Uri(&uri);
        if(!uri || wcscmp(uri,kIndex)!=0) a->put_Cancel(TRUE);
        CoTaskMemFree(uri); return S_OK;
      }).Get(),&token);
    if(FAILED(hr)) return hr;
    view->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
      [](ICoreWebView2*,ICoreWebView2NewWindowRequestedEventArgs* a)->HRESULT{
        return a->put_Handled(TRUE);
      }).Get(),&token);
    view->add_PermissionRequested(Callback<ICoreWebView2PermissionRequestedEventHandler>(
      [](ICoreWebView2*,ICoreWebView2PermissionRequestedEventArgs* a)->HRESULT{
        return a->put_State(COREWEBVIEW2_PERMISSION_STATE_DENY);
      }).Get(),&token);
    // Only the packaged document can submit a job. Network access, if requested,
    // is handled by the separate worker with a fixed set of provider endpoints.
    hr=view->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(
      [](ICoreWebView2*,ICoreWebView2WebMessageReceivedEventArgs* a)->HRESULT{
        LPWSTR source=nullptr,packet=nullptr;
        if(!closing && SUCCEEDED(a->get_Source(&source)) && source && wcscmp(source,kIndex)==0 &&
           SUCCEEDED(a->TryGetWebMessageAsString(&packet)) && packet) {
            if(wcscmp(packet,L"cancel")==0) Engine::stop();
            else if(wcscmp(packet,L"model-folder")==0 || wcscmp(packet,L"data-folder")==0){
              const auto folder=wcscmp(packet,L"model-folder")==0 ? Library::modelDir() : Library::root;
              const DWORD attr=GetFileAttributesW(folder.c_str());
              if(!folder.empty() && attr!=INVALID_FILE_ATTRIBUTES && (attr&FILE_ATTRIBUTE_DIRECTORY))
                ShellExecuteW(host,L"open",folder.c_str(),nullptr,nullptr,SW_SHOWNORMAL);
            }
            else if(wcscmp(packet,L"data-choose")==0){
              if(Library::choose(host) && view)
                view->PostWebMessageAsJson(LR"({"type":"libraryChosen"})");
            }
            else if(wcsncmp(packet,L"source-url:",11)==0)openCitation(packet+11);
            else if(wcscmp(packet,L"license-decline")==0) PostMessageW(host,WM_CLOSE,0,0);
            else if(wcscmp(packet,L"open-chat-website")==0){
              ShellExecuteW(host,L"open",L"https://chatgpt.com/",nullptr,nullptr,SW_SHOWNORMAL);
            }
            else if(wcscmp(packet,L"runtime-help")==0){
              if(MessageBoxW(host,L"在默认浏览器打开微软的 Visual C++ 运行库说明页？请选择 x64。歌灯不会自动下载或安装。",kTitle,MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2)==IDYES)
                ShellExecuteW(host,L"open",L"https://learn.microsoft.com/zh-cn/cpp/windows/latest-supported-vc-redist/",nullptr,nullptr,SW_SHOWNORMAL);
            }
            else if(packet[0]==L'{') Engine::start(host,packet);
            SecureZeroMemory(packet,wcslen(packet)*sizeof(wchar_t));
        }
        CoTaskMemFree(packet);CoTaskMemFree(source);return S_OK;
      }).Get(),&token);
    if(FAILED(hr))return hr;
    hr=view->AddWebResourceRequestedFilter(L"https://*",COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL);
    if(FAILED(hr)) return hr;
    hr=view->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(serve).Get(),&token);
    if(FAILED(hr)) return hr;
    hr=view->add_NavigationCompleted(Callback<ICoreWebView2NavigationCompletedEventHandler>(
      [](ICoreWebView2*,ICoreWebView2NavigationCompletedEventArgs* a)->HRESULT{
        BOOL ok=FALSE; a->get_IsSuccess(&ok);
        if(!ok){if(!ready)fail(E_FAIL,L"载入歌灯");return S_OK;}
        if(host&&!closing) PostMessageW(host,kHostReady,0,0);
        return S_OK;
      }).Get(),&token);
    if(FAILED(hr)) return hr;
    view->add_ProcessFailed(Callback<ICoreWebView2ProcessFailedEventHandler>(
      [](ICoreWebView2*,ICoreWebView2ProcessFailedEventArgs* a)->HRESULT{
        COREWEBVIEW2_PROCESS_FAILED_KIND k{};
        if(SUCCEEDED(a->get_ProcessFailedKind(&k)) &&
           (k==COREWEBVIEW2_PROCESS_FAILED_KIND_BROWSER_PROCESS_EXITED ||
            k==COREWEBVIEW2_PROCESS_FAILED_KIND_RENDER_PROCESS_EXITED)) {
          fail(E_FAIL,L"运行播放界面");
        }
        return S_OK;
      }).Get(),&token);
    return view->Navigate(kIndex);
}
static void initView() {
    HRESULT hr=CreateCoreWebView2EnvironmentWithOptions(nullptr,profile.c_str(),nullptr,
      Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
      [](HRESULT result,ICoreWebView2Environment* env)->HRESULT{
        if(closing||!host) return S_OK;
        if(FAILED(result)||!env){fail(result,L"启动 WebView2");return S_OK;}
        environment=env;
        HRESULT created=env->CreateCoreWebView2Controller(host,
          Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
          [](HRESULT result,ICoreWebView2Controller* ct)->HRESULT{
            if(closing||!host)return S_OK;
            if(FAILED(result)||!ct){fail(result,L"准备播放窗口");return S_OK;}
            HRESULT ok=setup(ct);
            if(FAILED(ok))fail(ok,L"初始化播放器");
            return S_OK;
          }).Get());
        if(FAILED(created)) fail(created,L"创建播放窗口");
        return S_OK;
      }).Get());
    if(FAILED(hr))fail(hr,L"查找 WebView2 运行时");
}

static void splash(HWND w) {
    PAINTSTRUCT ps{}; HDC dc=BeginPaint(w,&ps);RECT rect{};GetClientRect(w,&rect);
    FillRect(dc,&rect,backdrop);
    if(!ready){
        UINT dpi=GetDpiForWindow(w);
        auto scale=[dpi](int x){return MulDiv(x,dpi,96);};
        auto logo=static_cast<HICON>(LoadImageW(GetModuleHandleW(nullptr),MAKEINTRESOURCEW(100),IMAGE_ICON,
                                     scale(76),scale(76),LR_DEFAULTCOLOR));
        DrawIconEx(dc,rect.right/2-scale(38),rect.bottom/2-scale(69),logo,scale(76),scale(76),0,nullptr,DI_NORMAL);
        DestroyIcon(logo);
        HFONT f=CreateFontW(-scale(19),0,0,0,FW_MEDIUM,FALSE,FALSE,FALSE,DEFAULT_CHARSET,OUT_DEFAULT_PRECIS,
                           CLIP_DEFAULT_PRECIS,CLEARTYPE_QUALITY,DEFAULT_PITCH,L"Microsoft YaHei UI");
        auto old=SelectObject(dc,f);
        rect.top=rect.bottom/2+scale(25);SetBkMode(dc,TRANSPARENT);SetTextColor(dc,RGB(241,229,227));
        DrawTextW(dc,L"歌灯    日语跟唱",-1,&rect,DT_CENTER|DT_TOP|DT_SINGLELINE);
        SelectObject(dc,old);DeleteObject(f);
    }
    EndPaint(w,&ps);
}
static LRESULT CALLBACK proc(HWND w,UINT code,WPARAM wp,LPARAM lp){
    switch(code){
    case Engine::ResultMessage:{
        std::unique_ptr<Engine::Event> event(reinterpret_cast<Engine::Event*>(lp));
        if(event && !closing && view && event->id==Engine::generation)
            view->PostWebMessageAsJson(event->json.c_str());
        return 0;
    }
    case WM_ERASEBKGND:return 1;
    case WM_PAINT:splash(w);return 0;
    case WM_SIZE:
        if (controller && ready) {
           controller->put_IsVisible(wp!=SIZE_MINIMIZED);
           if(wp!=SIZE_MINIMIZED)resize();
        }
        return 0;
    case WM_MOVE:if(controller)controller->NotifyParentWindowPositionChanged();break;
    case WM_SETFOCUS:
        if(controller && ready) controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        return 0;
    case WM_GETMINMAXINFO:{
        auto m=reinterpret_cast<MINMAXINFO*>(lp);
        int d=static_cast<int>(GetDpiForWindow(w));
        m->ptMinTrackSize.x=MulDiv(540,d,96);
        m->ptMinTrackSize.y=MulDiv(520,d,96);
        return 0;
    }
    case WM_DPICHANGED:{
        RECT* r=reinterpret_cast<RECT*>(lp);
        SetWindowPos(w,nullptr,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOZORDER|SWP_NOACTIVATE);
        resize();return 0;
    }
    case kHostError:{
        if(closing)return 0;
        closing=true;
        wchar_t msg[600]{};
        swprintf_s(msg,L"无法%s（0x%08X）。\n\n请检查本机的 Microsoft Edge WebView2 运行时和用户数据目录是否可用。\n是否打开微软的运行时下载页面？",
           reinterpret_cast<const wchar_t*>(lp),static_cast<unsigned>(wp));
        if(MessageBoxW(w,msg,kTitle,MB_YESNO|MB_ICONERROR|MB_DEFBUTTON2)==IDYES)
            ShellExecuteW(w,L"open",kSupport,nullptr,nullptr,SW_SHOWNORMAL);
        DestroyWindow(w);return 0;
    }
    case kHostReady:
        ready=true;resize();
        if(controller){
            controller->put_IsVisible(!IsIconic(w));
            if(GetForegroundWindow()==w)controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        }
        return 0;
    case WM_CLOSE:DestroyWindow(w);return 0;
    case WM_DESTROY:
        closing=true;host=nullptr;
        Engine::drain(w);
        if(controller)controller->Close();
        view.Reset(); controller.Reset(); environment.Reset();
        PostQuitMessage(0);return 0;
    }
    return DefWindowProcW(w,code,wp,lp);
}
static int run(HINSTANCE instance,int show){
    // Use one copy per desktop so two independent windows cannot overwrite a lesson.
    if(HWND existing=FindWindowW(kClass,nullptr)){
        if(IsIconic(existing))ShowWindow(existing,SW_RESTORE);
        SetForegroundWindow(existing);return 0;
    }
    HRSRC data=FindResourceW(instance,MAKEINTRESOURCEW(200),RT_RCDATA);
    if(!data)return 2;
    payloadSize=SizeofResource(instance,data);
    payload=static_cast<const BYTE*>(LockResource(LoadResource(instance,data)));
    if(!payload || !payloadSize)return 2;
    HANDLE instanceGuard=CreateMutexW(nullptr,FALSE,L"Local\\GeDeng.Community.Library.22");
    if(!instanceGuard||GetLastError()==ERROR_ALREADY_EXISTS){
        if(instanceGuard)CloseHandle(instanceGuard);
        MessageBoxW(nullptr,L"歌灯正在启动或迁移数据，请稍候再打开。",kTitle,MB_OK|MB_ICONINFORMATION);
        return 0;
    }
    if(!Library::prepare(profile,kTitle)){CloseHandle(instanceGuard);return 3;}
    backdrop=CreateSolidBrush(RGB(12,14,29));
    WNDCLASSEXW wc{};
    wc.cbSize=sizeof(wc);wc.lpfnWndProc=proc;wc.hInstance=instance;wc.lpszClassName=kClass;
    wc.hbrBackground=backdrop;wc.hCursor=LoadCursorW(nullptr,IDC_ARROW);
    wc.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(100));
    wc.hIconSm=static_cast<HICON>(LoadImageW(instance,MAKEINTRESOURCEW(100),IMAGE_ICON,
                                   GetSystemMetrics(SM_CXSMICON),GetSystemMetrics(SM_CYSMICON),LR_SHARED));
    if(!RegisterClassExW(&wc))return 4;
    RECT r{};SystemParametersInfoW(SPI_GETWORKAREA,0,&r,0);
    const int dpi=static_cast<int>(GetDpiForSystem());
    int width=std::min<int>(MulDiv(1380,dpi,96),(r.right-r.left)*94/100);
    int height=std::min<int>(MulDiv(900,dpi,96),(r.bottom-r.top)*94/100);
    host=CreateWindowExW(0,kClass,kTitle,WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
      (r.left+r.right-width)/2,(r.top+r.bottom-height)/2,width,height,nullptr,nullptr,instance,nullptr);
    if(!host)return 5;
    BOOL dark=TRUE;COLORREF title=RGB(16,17,34);
    DwmSetWindowAttribute(host,20,&dark,sizeof(dark));
    DwmSetWindowAttribute(host,35,&title,sizeof(title));
    if(show==SW_SHOWNORMAL&&height<MulDiv(730,dpi,96))show=SW_MAXIMIZE;
    ShowWindow(host,show);UpdateWindow(host);
    initView();
    MSG msg{};
    while(GetMessageW(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}
    UnregisterClassW(kClass,instance);DeleteObject(backdrop);CloseHandle(instanceGuard);
    return static_cast<int>(msg.wParam);
}
int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,LPWSTR,int show) {
    if(FAILED(OleInitialize(nullptr)))return 1;
    SetCurrentProcessExplicitAppUserModelID(L"GeDeng.Singing.Community.2");
    int result=run(instance,show);
    OleUninitialize();return result;
}
