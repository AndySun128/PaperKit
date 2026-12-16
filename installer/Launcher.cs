using System;
using System.IO;
using System.Drawing;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Net;
using System.Net.Sockets;
using Microsoft.Win32;
class Launcher {
 static Process server;
 static NotifyIcon tray;
 static int port=8765;
 static bool closing;
 static void Open(){Process.Start(new ProcessStartInfo("http://127.0.0.1:"+port+"/"){UseShellExecute=true});}
 static void Uninstall(){
  if(MessageBox.Show("卸载卷研及其安装的程序文件？试卷、知识库和模型配置会保留。","卷研",MessageBoxButtons.OKCancel)!=DialogResult.OK)return;
  string[] cfg=File.ReadAllLines("locations.txt");
  foreach(string file in File.ReadAllLines("files.txt")){
   if(file.Contains("..")||file.Contains(":")||file.StartsWith("/")||file.Contains("\\"))continue;
   string path=file.StartsWith("program/")?Path.Combine(Kit.Here,file):Path.Combine(cfg[1],file);
   if(File.Exists(path))File.Delete(path);
  }
  if(Kit.Installed()==Kit.Here){
   File.Delete(Kit.Link);File.Delete(Kit.Desktop);
   Registry.CurrentUser.DeleteSubKeyTree(Kit.Key,false);
  }
  File.Delete(".paperkit-install");File.Delete(Path.Combine(cfg[1],".paperkit-runtime"));File.Delete("locations.txt");File.Delete("files.txt");
  MessageBox.Show("程序已卸载。知识库已保留在 "+cfg[0]+"。可以手动删除剩余的启动器和空文件夹。");
 }
 [STAThread]static void Main(string[] args){
  Application.EnableVisualStyles();Directory.SetCurrentDirectory(Kit.Here);
  try{
   bool first;
   using(var signal=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\PaperKit_"+Kit.Here.ToLowerInvariant().GetHashCode().ToString("X"),out first)){
    if(!first){if(args.Length>0)MessageBox.Show("请先从托盘退出卷研。");else signal.Set();return;}
    if(args.Length>0&&args[0]=="--uninstall"){Uninstall();return;}
    var cfg=File.ReadAllLines("locations.txt");
    for(;port<8865;port++){
     var probe=new TcpListener(IPAddress.Loopback,port);
     try{probe.Start();break;}catch(SocketException){}finally{probe.Stop();}
    }
    if(port>=8865)throw new Exception("本机端口繁忙");
    server=Process.Start(Kit.Command(Kit.Here,cfg,false,port));
    string err="";server.ErrorDataReceived+=delegate(object sender,DataReceivedEventArgs a){if(a.Data!=null&&err.Length<1500)err+=a.Data+"\n";};server.BeginErrorReadLine();
    var ready=server.StandardOutput.ReadLineAsync();
    if(!ready.Wait(30000)||ready.Result==null||!ready.Result.StartsWith("PaperKit"))throw new Exception(err.Length>0?err:"服务启动失败，请重新安装或检查端口。");
    if(args.Length>0&&args[0]=="--smoke"){
     using(var wc=new WebClient())if(!wc.DownloadString("http://127.0.0.1:"+port+"/").Contains("theme.js"))throw new Exception("UI missing");
     return;
    }
    var menu=new ContextMenu();
    menu.MenuItems.Add("打开卷研",delegate{Open();});
    menu.MenuItems.Add("打开知识库目录",delegate{Process.Start("explorer.exe",Kit.Q(cfg[0]));});
    menu.MenuItems.Add("退出卷研",delegate{closing=true;Application.Exit();});
    tray=new NotifyIcon{Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath),Text="卷研 PaperKit · "+port,ContextMenu=menu,Visible=true};
    tray.DoubleClick+=delegate{Open();};
    var timer=new System.Windows.Forms.Timer{Interval=350};
    timer.Tick+=delegate{if(signal.WaitOne(0))Open();if(!closing&&server.HasExited){MessageBox.Show("卷研服务已退出");Application.Exit();}};
    timer.Start();Open();Application.Run();
   }
  }catch(Exception e){if(args.Length>0&&args[0]=="--smoke"){Console.Error.WriteLine(e);Environment.ExitCode=1;}else MessageBox.Show(e.Message,"卷研启动器");}
  finally{if(tray!=null)tray.Dispose();if(server!=null&&!server.HasExited)server.Kill();}
 }
}
