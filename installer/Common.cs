using System;
using System.IO;
using System.Diagnostics;
using Microsoft.Win32;
using System.Windows.Forms;
using System.Linq;
static class Kit {
 public const string Key=@"Software\Microsoft\Windows\CurrentVersion\Uninstall\PaperKit";
 public static string Here=AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
 public static string Link=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs),"卷研 PaperKit.lnk");
 public static string Desktop=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),"卷研 PaperKit.lnk");
 public static string Installed(){using(var k=Registry.CurrentUser.OpenSubKey(Key))return k==null?null:k.GetValue("InstallLocation") as string;}
 public static string Q(string s){return "\""+s+"\"";}
 public static ProcessStartInfo Command(string dir,string[] cfg,bool check,int port) {
  string runtime=cfg[1],app=Path.Combine(dir,"program"),python=cfg[2];
  string local=Path.Combine(runtime,@"python\python.exe");
  if(!File.Exists(python))python=local;
  var p=new ProcessStartInfo(python,(python==local?"-I ":"-E ")+"-B -X utf8 -c "+Q("import sys,runpy;sys.path.insert(0,sys.argv.pop(1));runpy.run_path(sys.argv[1],run_name='__main__')")+" "+Q(app)+" "+(check?"setup_runtime.py Check":"app.py --quiet"));
  p.UseShellExecute=false;p.CreateNoWindow=true;p.WorkingDirectory=app;
  p.RedirectStandardOutput=true;p.RedirectStandardError=true;p.StandardOutputEncoding=System.Text.Encoding.UTF8;p.StandardErrorEncoding=System.Text.Encoding.UTF8;
  p.EnvironmentVariables["PAPERKIT_DATA"]=cfg[0];p.EnvironmentVariables["PAPERKIT_PORT"]=port.ToString();
  p.EnvironmentVariables["PATH"]=Path.Combine(runtime,"bin")+";"+p.EnvironmentVariables["PATH"];
  p.EnvironmentVariables["TECTONIC_CACHE_DIR"]=Path.Combine(runtime,"texcache");
  p.EnvironmentVariables["PYTHONIOENCODING"]="utf-8";
  return p;
 }
}
