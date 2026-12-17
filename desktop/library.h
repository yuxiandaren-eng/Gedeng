#pragma once
#include <shobjidl.h>
// Filesystem paths flow from the shell picker or this trusted helper only.
// Always finish the verified copy before starting the embedded web view.
namespace Library {
using std::wstring;
static wstring root;
static wstring modelDir(){return root+L"\\离线模型";}
static bool prepare(wstring& profile,const wchar_t* title){
    const auto folder=Engine::directory();
    const wstring exe=folder+L"\\python.exe";
    wchar_t overridePath[32768]{};
    DWORD len=GetEnvironmentVariableW(L"WEBVIEW2_USER_DATA_FOLDER",overridePath,32768);
    if(len>0 && len<32768){
        // Managed WebView2 folders (including isolated test desktops) do not
        // import or mutate a different user's existing library.
        profile.assign(overridePath,len);
        root=profile+L"\\GeDengData";
        const auto meta=root+L"\\Private";
        SetEnvironmentVariableW(L"GEDENG_PRIVATE_ROOT",meta.c_str());
        SetEnvironmentVariableW(L"GEDENG_DATA_ROOT",root.c_str());
        SetEnvironmentVariableW(L"GEDENG_CHOSEN",nullptr);
        return true;
    }
    PWSTR local=nullptr;
    if(FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,KF_FLAG_CREATE,nullptr,&local))){
        MessageBoxW(nullptr,L"无法读取当前 Windows 用户的数据位置。",title,MB_OK|MB_ICONERROR);
        return false;
    }
    const wstring meta=wstring(local)+L"\\GeDengCommunity"; CoTaskMemFree(local);
    SetEnvironmentVariableW(L"GEDENG_PRIVATE_ROOT",meta.c_str());
    SetEnvironmentVariableW(L"GEDENG_CHOSEN",nullptr);
    SetEnvironmentVariableW(L"GEDENG_DATA_ROOT",nullptr);
    SECURITY_ATTRIBUTES sa{sizeof(sa),nullptr,TRUE};
    HANDLE rd=nullptr,wr=nullptr;
    HANDLE nullDevice=CreateFileW(L"NUL",GENERIC_READ|GENERIC_WRITE,FILE_SHARE_READ|FILE_SHARE_WRITE,&sa,OPEN_EXISTING,0,nullptr);
    STARTUPINFOW si{};si.cb=sizeof(si);
    si.dwFlags=STARTF_USESTDHANDLES|STARTF_USESHOWWINDOW;si.wShowWindow=SW_HIDE;
    PROCESS_INFORMATION process{};
    wstring command=L"\""+exe+L"\" -I -B -u storage.pyc";
    BOOL started=FALSE;
    if(nullDevice!=INVALID_HANDLE_VALUE && CreatePipe(&rd,&wr,&sa,4096) && SetHandleInformation(rd,HANDLE_FLAG_INHERIT,0)){
        si.hStdInput=nullDevice;si.hStdError=nullDevice;si.hStdOutput=wr;
        started=CreateProcessW(exe.c_str(),command.data(),nullptr,nullptr,TRUE,CREATE_NO_WINDOW,nullptr,folder.c_str(),&si,&process);
    }
    if(wr)CloseHandle(wr);
    if(nullDevice!=INVALID_HANDLE_VALUE)CloseHandle(nullDevice);
    std::string result;
    DWORD code=1;
    if(started){
        char buf[1024]; DWORD count=0;
        while(ReadFile(rd,buf,sizeof(buf),&count,nullptr) && count>0){
            if(result.size()<4096)result.append(buf,count);
        }
        WaitForSingleObject(process.hProcess,INFINITE);
        GetExitCodeProcess(process.hProcess,&code);
        CloseHandle(process.hThread);CloseHandle(process.hProcess);
    }
    if(rd)CloseHandle(rd);
    auto data=Engine::wide(result);
    data.erase(std::remove(data.begin(),data.end(),L'\r'),data.end());
    auto split=data.find(L'\n');
    root=data.substr(0,split);
    wstring note=split==wstring::npos?L"":data.substr(split+1);
    while(!note.empty() && note.back()==L'\n')note.pop_back();
    if(code || root.size()<4 || root[1]!=L':' || GetFileAttributesW(root.c_str())==INVALID_FILE_ATTRIBUTES){
        MessageBoxW(nullptr,root==L"ERROR"&&!note.empty()?note.c_str():L"无法打开数据目录。请将整个压缩包解压到可写文件夹，并保留 Engine 目录。",title,MB_OK|MB_ICONERROR);
        return false;
    }
    if(!note.empty())MessageBoxW(nullptr,note.c_str(),title,MB_OK|MB_ICONINFORMATION);
    SetEnvironmentVariableW(L"GEDENG_DATA_ROOT",root.c_str());
    profile=root+L"\\WebView2";
    return true;
}
static bool choose(HWND host){
    Microsoft::WRL::ComPtr<IFileOpenDialog> picker;
    if(FAILED(CoCreateInstance(CLSID_FileOpenDialog,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&picker))))return false;
    DWORD flags=0;picker->GetOptions(&flags);
    picker->SetOptions(flags|FOS_PICKFOLDERS|FOS_FORCEFILESYSTEM|FOS_PATHMUSTEXIST|FOS_DONTADDTORECENT);
    picker->SetTitle(L"选择新位置 · 将在歌灯协作版数据下建立个人目录");
    picker->SetOkButtonLabel(L"选择此位置");
    Microsoft::WRL::ComPtr<IShellItem> item;
    if(FAILED(picker->Show(host)) || FAILED(picker->GetResult(&item)))return false;
    PWSTR selected=nullptr;
    if(FAILED(item->GetDisplayName(SIGDN_FILESYSPATH,&selected))||!selected)return false;
    const wstring path(selected); CoTaskMemFree(selected);
    const wstring message=L"下次启动时，将曲库、收藏、设置和离线模型复制到\n"+path+
        L"\\歌灯协作版数据 下的个人目录。\n\n校验通过后才会切换，原目录保留作备份。确定继续？";
    if(MessageBoxW(host,message.c_str(),L"更改数据位置",MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2)!=IDYES)return false;
    return SetEnvironmentVariableW(L"GEDENG_CHOSEN",path.c_str())!=FALSE;
}
}
