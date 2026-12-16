using System;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Drawing;
using System.Windows.Forms;
using System.IO.Compression;
using System.Collections.Generic;
using System.Diagnostics;
using Microsoft.Win32;
using System.Threading.Tasks;

class Setup:Form{
 static string DefaultDir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),@"Programs\PaperKit");
 static string D(string root,string name){return Path.Combine(root,name);}
 static string Full(string p){if(string.IsNullOrWhiteSpace(p)||!Path.IsPathRooted(p)||p.Trim().Length<4||p.Contains("\""))throw new Exception("请填写本机完整目录。");return Path.GetFullPath(p.Trim()).TrimEnd('\\');}
 static string usable;
 static bool Probe(string p){
  if(!File.Exists(p))return false;
  try{
   var start=new ProcessStartInfo(p,"-E -B -c "+Kit.Q("import sys,ssl,ctypes,PIL.Image,pymupdf;assert sys.version_info>=(3,10) and sys.maxsize>2**32 and hasattr(pymupdf.Page,'get_pixmap')")){UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Environment.SystemDirectory};
   using(var test=Process.Start(start)){if(!test.WaitForExit(10000)){test.Kill();return false;}return test.ExitCode==0;}
  }catch{return false;}
 }
 static string FindPython(){
  foreach(var v in new[]{"3.14","3.13","3.12","3.11","3.10"}){
   foreach(var hive in new[]{Registry.CurrentUser,Registry.LocalMachine}){
    try{using(var k=hive.OpenSubKey(@"Software\Python\PythonCore\"+v+@"\InstallPath")){
     if(k!=null){var p=k.GetValue("ExecutablePath") as string;if(Probe(p))return p;}
    }}catch{}
   }
   string py=@"C:\Python"+v.Replace(".","")+@"\python.exe";if(Probe(py))return py;
  }
  return null;
 }
 static HashSet<string> apps=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
 static Dictionary<string,int> libs=new Dictionary<string,int>(StringComparer.OrdinalIgnoreCase);
 static void Library(string path){
  try{
   if(!Directory.Exists(path)||libs.ContainsKey(path))return;
   var count=Directory.GetDirectories(path).Count(d=>File.Exists(D(d,"paper.json")));
   if(count>0||File.Exists(D(path,"agent.token"))||File.Exists(D(path,"settings.json"))&&Directory.Exists(D(path,"texcache")))libs[path]=count;
  }catch{}
 }
 static void Scan(string path,int depth){
  if(string.IsNullOrEmpty(path)||!Directory.Exists(path))return;
  try{
   if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)return;
   if(File.Exists(D(path,"PaperKit.exe"))&&File.Exists(D(path,"locations.txt"))){
    apps.Add(path);Library(File.ReadAllLines(D(path,"locations.txt"))[0]);
   }
   if(File.Exists(D(path,"app.py"))&&File.Exists(D(path,"vault.py"))){apps.Add(path);Library(D(path,"data"));return;}
   if(File.Exists(D(path,"agent.token"))){Library(path);return;}
   if(depth<=0)return;
   foreach(var dir in Directory.EnumerateDirectories(path).Take(350)){
    string n=Path.GetFileName(dir).ToLowerInvariant();
    if(n.Contains("paperkit")||n.Contains("卷研")||n.Contains("知识库")||n=="data"||n=="outputs"||n=="programs"||n=="codex"||System.Text.RegularExpressions.Regex.IsMatch(Path.GetFileName(path),@"^\d{4}-\d{2}-\d{2}$")||System.Text.RegularExpressions.Regex.IsMatch(n,@"^\d{4}-\d{2}-\d{2}$")){
     Library(dir);Scan(dir,depth-1);
    }
   }
  }catch{}
 }
 static DateTime Updated(string path){
  try{return Directory.GetDirectories(path).SelectMany(d=>new[]{D(d,"paper.json"),D(d,"catalog.json")}).Where(File.Exists).Select(File.GetLastWriteTimeUtc).DefaultIfEmpty(DateTime.MinValue).Max();}catch{return DateTime.MinValue;}
 }
 static void Discover(){
  Scan(Kit.Installed(),1);Scan(Kit.Here,3);Scan(DefaultDir,1);
  foreach(var dir in new[]{Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory),Environment.GetFolderPath(Environment.SpecialFolder.MyDocuments),D(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"Downloads"),Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)})Scan(dir,6);
  foreach(var drive in DriveInfo.GetDrives())if(drive.DriveType==DriveType.Fixed&&drive.IsReady)Scan(drive.RootDirectory.FullName,2);
 }
 static void Shortcut(string file,string app){
  dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
  dynamic link=shell.CreateShortcut(file);link.TargetPath=D(app,"PaperKit.exe");link.WorkingDirectory=app;link.IconLocation=D(app,"PaperKit.exe");link.Save();
 }
 static void Install(string app,string library,string runtime,bool reuse,bool desktop,bool smoke,Action<int,string> report){
  app=Full(app);library=Full(library);runtime=Full(runtime);
  string prg=D(app,"program");
  if(library.Equals(app,StringComparison.OrdinalIgnoreCase)||runtime.Equals(app,StringComparison.OrdinalIgnoreCase)||new[]{prg,runtime}.Any(p=>(library+"\\").StartsWith(p+"\\",StringComparison.OrdinalIgnoreCase))||(runtime+"\\").StartsWith(prg+"\\",StringComparison.OrdinalIgnoreCase)||(prg+"\\").StartsWith(runtime+"\\",StringComparison.OrdinalIgnoreCase))throw new Exception("程序、运行环境与资料目录不能指向同一位置，请分别选择子目录。");
  bool upgrade=File.Exists(D(app,".paperkit-install"))||File.Exists(D(app,"locations.txt"))&&File.Exists(D(app,"files.txt"));
  if(!upgrade&&(File.Exists(D(app,"locations.txt"))||File.Exists(D(app,"files.txt"))||File.Exists(D(app,"PaperKit.exe"))||Directory.Exists(prg)))throw new Exception("目标已有其他程序，请指定独立安装目录。");
  if(File.Exists(D(runtime,".paperkit-runtime"))){
   var owner=File.ReadAllText(D(runtime,".paperkit-runtime"));
   if(owner!="PaperKit"&&!owner.Equals(app,StringComparison.OrdinalIgnoreCase))throw new Exception("此运行环境属于其他安装，请指定新的子目录。");
  }
  if(Directory.Exists(runtime)&&Directory.EnumerateFileSystemEntries(runtime).Any()&&!File.Exists(D(runtime,".paperkit-runtime")))throw new Exception("运行环境请指定空目录或卷研专用的运行环境目录。");
  if(File.Exists(D(library,"app.py"))||File.Exists(D(library,"paper.json")))throw new Exception("请选择包含全部试卷的 data 文件夹。");
  foreach(var path in new[]{app,library,runtime}){
   Directory.CreateDirectory(path);
   string test=D(path,Guid.NewGuid().ToString("N")+".tmp");File.WriteAllText(test,"");File.Delete(test);
  }
  if(upgrade&&File.Exists(D(app,"PaperKit.exe"))){try{using(var f=File.Open(D(app,"PaperKit.exe"),FileMode.Open,FileAccess.ReadWrite,FileShare.None)){} }catch{throw new Exception("请先从系统托盘退出卷研，再重新安装。");}}
  File.WriteAllText(D(app,".paperkit-install"),"PaperKit");
  File.WriteAllText(D(runtime,".paperkit-runtime"),app);
  var files=new List<string>();
  foreach(string res in new[]{"program.zip","runtime.zip"}){
   bool rt=res=="runtime.zip";
   using(var str=Assembly.GetExecutingAssembly().GetManifestResourceStream(res))
   using(var z=new ZipArchive(str,ZipArchiveMode.Read)){
    var list=z.Entries.Where(e=>!(reuse&&e.FullName.StartsWith("python/"))).ToList();
    long total=list.Sum(e=>e.Length),done=0;int last=-1;
    foreach(var e in list){
     string n=e.FullName;
     if(n.Contains("..")||n.Contains(":")||n.StartsWith("/")||n.Contains("\\"))throw new Exception("安装资源路径无效");
     string dest=D(rt?runtime:app,n);
     Directory.CreateDirectory(Path.GetDirectoryName(dest));
     e.ExtractToFile(dest,true);
     if(n!="PaperKit.exe")files.Add(n);
     done+=e.Length;int pc=rt?15+(int)(68*done/total):3+(int)(12*done/total);
     if(pc!=last){report(pc,!rt?"安装卷研程序":n.StartsWith("python/")?"配置独立 Python 环境":n.StartsWith("bin/")?"安装 TeX 编译器":"准备中文字体和数学宏包");last=pc;}
    }
   }
  }
  string[] cfg={library,runtime,reuse?usable:D(runtime,@"python\python.exe")};
  report(86,"验证中文、公式、图形与 PDF 编译，请稍候…");
  using(var test=Process.Start(Kit.Command(app,cfg,true,8765))){
   var output=test.StandardOutput.ReadToEndAsync();var error=test.StandardError.ReadToEndAsync();
   if(!test.WaitForExit(180000)){test.Kill();throw new Exception("编译检测超时，请重试。");}
   if(test.ExitCode!=0)throw new Exception("运行环境检查失败\n"+output.Result+error.Result);
  }
  File.WriteAllLines(D(app,"locations.txt"),cfg);
  if(upgrade&&File.Exists(D(app,"files.txt")))files.AddRange(File.ReadAllLines(D(app,"files.txt")).Where(f=>f.StartsWith("python/")&&File.Exists(D(runtime,f))));
  File.WriteAllLines(D(app,"files.txt"),files.Distinct());
  report(96,"保存位置和快捷方式");
  if(!smoke){
   using(var k=Registry.CurrentUser.CreateSubKey(Kit.Key)){
    k.SetValue("InstallLocation",app);k.SetValue("DisplayName","卷研 PaperKit");k.SetValue("DisplayVersion","1.0.0");
    k.SetValue("DisplayIcon",D(app,"PaperKit.exe"));k.SetValue("UninstallString",Kit.Q(D(app,"PaperKit.exe"))+" --uninstall");
   }
   Shortcut(Kit.Link,app);if(desktop)Shortcut(Kit.Desktop,app);
  }
  report(100,"安装完成");
 }
 ComboBox location=new ComboBox(),library=new ComboBox(),runtime=new ComboBox();
 Label status=new Label(),detail=new Label();
 ProgressBar bar=new ProgressBar();
 Button install=new Button();
 CheckBox existing=new CheckBox(),desktop=new CheckBox();
 bool working=true,finished;
 Label Title(string text,int top,int size){
  var l=new Label{Text=text,Left=28,Top=top,Width=624,Height=size>12?41:26,Font=new Font("Microsoft YaHei UI",size,size>12?FontStyle.Bold:FontStyle.Regular)};
  Controls.Add(l);return l;
 }
 void Row(ComboBox box,string title,int y){
  Title(title,y,10);box.SetBounds(28,y+28,515,30);Controls.Add(box);
  var btn=new Button{Text="浏览…"};btn.SetBounds(553,y+26,96,32);Controls.Add(btn);
  btn.Click+=delegate{using(var picker=new FolderBrowserDialog{Description=title,SelectedPath=box.Text})if(picker.ShowDialog()==DialogResult.OK)box.Text=picker.SelectedPath;};
 }
 Setup(){
  Font=new Font("Microsoft YaHei UI",10);AutoScaleMode=AutoScaleMode.Dpi;Text="卷研 PaperKit 安装向导";ClientSize=new Size(680,573);BackColor=Color.White;StartPosition=FormStartPosition.CenterScreen;FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;
  Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  Title("安装卷研 PaperKit",18,17).ForeColor=Color.FromArgb(8,115,99);
  Title("使用默认浏览器打开。检测到的路径可从下拉列表选择，也可手动指定。",63,10);
  Row(location,"应用安装位置",101);Row(library,"习题与知识库位置",174);
  detail=Title("正在查找已有试卷…",236,9);
  Row(runtime,"运行环境位置（包含离线排版组件）",269);
  existing.SetBounds(28,339,630,27);desktop.SetBounds(28,370,500,27);desktop.Text="创建桌面快捷方式";desktop.Checked=true;
  Controls.AddRange(new Control[]{existing,desktop});
  status=Title("正在检测已有安装与 Python 环境…",409,10);
  bar.SetBounds(28,444,621,16);bar.Style=ProgressBarStyle.Marquee;Controls.Add(bar);
  install.SetBounds(464,489,185,47);install.Enabled=false;install.Text="开始安装";install.BackColor=Color.Teal;install.ForeColor=Color.White;install.FlatStyle=FlatStyle.Flat;Controls.Add(install);
  var close=new Button{Text="取消"};close.SetBounds(28,489,110,47);close.Click+=delegate{Close();};Controls.Add(close);
  string prior="",priorLib="";
  location.TextChanged+=delegate{if(runtime.Text==""||runtime.Text==prior)runtime.Text=D(location.Text,"runtime");prior=D(location.Text,"runtime");
   if(library.Text==""||library.Text==priorLib)library.Text=D(location.Text,"data");
   priorLib=D(location.Text,"data");
   if(apps.Contains(location.Text)&&libs.ContainsKey(priorLib))library.Text=priorLib;};
  library.TextChanged+=delegate{detail.Text=libs.ContainsKey(library.Text)?"找到 "+libs[library.Text]+" 套试卷，将直接使用此目录，不移动资料。":"新建或使用所选目录，已有资料将保留。";};
  Shown+=async delegate{
   try{await Task.Run(()=>{Discover();usable=FindPython();});}catch{usable=null;}
   location.Items.AddRange(apps.ToArray());location.Text=Kit.Installed()??DefaultDir;
   library.Items.AddRange(libs.OrderByDescending(k=>k.Value).Select(k=>k.Key).ToArray());
   string config=D(location.Text,"locations.txt");
   var paths=File.Exists(config)?File.ReadAllLines(config):new string[0];
   library.Text=paths.Length>0?paths[0]:libs.Count>0?libs.OrderByDescending(k=>k.Value).ThenByDescending(k=>Updated(k.Key)).First().Key:D(location.Text,"data");
   if(paths.Length>1)runtime.Text=paths[1];
   existing.Text=usable==null?"未找到可用 Python，将在运行环境目录离线安装":"复用已检测的 Python · "+usable;
   existing.Enabled=existing.Checked=usable!=null;
   status.Text="检测到 "+apps.Count+" 处安装、"+libs.Count+" 个资料库。请核对路径。";
   bar.Style=ProgressBarStyle.Continuous;working=false;install.Enabled=true;
  };
  FormClosing+=delegate(object sender,FormClosingEventArgs e){if(working)e.Cancel=true;};
  install.Click+=async delegate{
   if(finished){Process.Start(D(location.Text,"PaperKit.exe"));Close();return;}
   string app=location.Text,lib=library.Text,rt=runtime.Text;bool reuse=existing.Checked,shortcut=desktop.Checked;
   working=true;bar.Value=1;
   foreach(Control c in Controls)if(!(c is Label||c is ProgressBar))c.Enabled=false;
   try{
    await Task.Run(()=>Install(app,lib,rt,reuse,shortcut,false,(pc,msg)=>Invoke(new Action(()=>{status.Text=msg+"  "+pc+"%";bar.Value=pc;}))));
    finished=true;install.Text="启动卷研";close.Text="关闭";
   }catch(Exception ex){MessageBox.Show(ex.Message,"未完成安装");status.Text="请检查目录和文件权限后重试。";foreach(Control c in Controls)c.Enabled=true;existing.Enabled=usable!=null;}
   working=false;install.Enabled=close.Enabled=true;
  };
 }
 [STAThread] static int Main(string[] args){
  if(args.Length>=2&&args[0]=="--test-install"){
   try{string path=Full(args[1]);if(Directory.Exists(path))throw new Exception("test directory must be new");
    usable=args.Length>2?FindPython():null;
    Install(D(path,"应用"),D(path,"习题"),D(path,"环境"),usable!=null,false,true,(n,s)=>{});return 0;
   }catch(Exception e){File.WriteAllText(args[1]+".error.txt",e.ToString());return 1;}
  }
  Application.EnableVisualStyles();Application.Run(new Setup());return 0;
 }
}
