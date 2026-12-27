using System;
using System.Diagnostics;
using System.Windows.Forms;
using System.Drawing;
using System.Net;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
[assembly:System.Reflection.AssemblyVersion("0.5.10.0")][assembly:System.Reflection.AssemblyFileVersion("0.5.10.0")]
[assembly:System.Reflection.AssemblyProduct("INKFRAME Studio")]
class Ink {
 const string root=@"E:\INKFRAME-Studio\Dev", url="http://127.0.0.1:18784/";
 [DllImport("kernel32.dll")] static extern IntPtr CreateJobObject(IntPtr x,string name);
 [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr j,int c,IntPtr data,int len);
 [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr j,IntPtr h);
 [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
 static bool Ready(string path,string match){
 try{var r=(HttpWebRequest)WebRequest.Create(url+path);r.Proxy=null;r.Timeout=4000;using(var resp=r.GetResponse())using(var sr=new StreamReader(resp.GetResponseStream()))return sr.ReadToEnd().Contains(match);}catch{return false;}}
 static IntPtr job=IntPtr.Zero; static Process server;
 // Python and the AI live in one job: closing it ends both.
 static void Stop(){if(job!=IntPtr.Zero)CloseHandle(job);job=IntPtr.Zero;}
 static void Start(){
 Stop();
 job=CreateJobObject(IntPtr.Zero,null);
 var mem=Marshal.AllocHGlobal(144);
 for(int i=0;i<144;i+=4)Marshal.WriteInt32(mem,i,0);
 Marshal.WriteInt32(mem,16,0x2000);
 if(!SetInformationJobObject(job,9,mem,144))throw new Exception("Cannot initialize process group");
 Marshal.FreeHGlobal(mem);
 var info=new ProcessStartInfo(@"E:\INKFRAME-Studio\Engine\.venv\Scripts\python.exe","ink058.py --test"){WorkingDirectory=root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardError=true};
 var p=Process.Start(info);
 if(!AssignProcessToJobObject(job,p.Handle)){p.Kill();throw new Exception("Cannot manage background process");}
 p.ErrorDataReceived+=(s,e)=>{if(e.Data!=null)try{File.AppendAllText(@"E:\INKFRAME-Studio\Workspace\v058-launcher.log",e.Data+Environment.NewLine);}catch{}};
 p.BeginErrorReadLine();
 server=p;
 }
 static void Open(){Process.Start(new ProcessStartInfo(url){UseShellExecute=true});}
 [STAThread] static int Main(string[] args){
 bool test=args.Length>0 && args[0]=="--check";
 bool first;
 using(var mutex=new Mutex(true,@"Local\InkframeDesktop18784",out first)){
 try{
 if(!first || Ready("","INKFRAME")){if(!test)Open();return 2;}
 Start();
 for(int i=0;!Ready("","INKFRAME");i++){if(i>50||server.HasExited)throw new Exception("Cannot start INKFRAME. See v058-launcher.log");Thread.Sleep(250);}
 if(test){for(int i=0;i<100;i++){if(Ready("status","NVIDIA"))return 0;Thread.Sleep(500);}return 3;}
 using(var tray=new NotifyIcon()){
 tray.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
 tray.Text="INKFRAME 0.5.10 • Double-click to open";
 var menu=new ContextMenuStrip();
 menu.Items.Add("เปิด INKFRAME",null,(s,e)=>Open());
 // The server ended by itself: start it again, at most 3 times in 5 minutes. Open pages save their work as soon as it answers.
 var tries=new System.Collections.Generic.List<DateTime>();bool gaveUp=false;
 Action again=()=>{try{Start();tray.ShowBalloonTip(5000,"INKFRAME","เริ่มระบบเบื้องหลังใหม่แล้ว หน้าที่เปิดอยู่จะบันทึกงานให้เอง",ToolTipIcon.Info);}
 catch(Exception e){gaveUp=true;tray.ShowBalloonTip(10000,"INKFRAME","เริ่มระบบเบื้องหลังใหม่ไม่ได้: "+e.Message,ToolTipIcon.Error);}};
 menu.Items.Add("เริ่มระบบเบื้องหลังและ AI ใหม่",null,(s,e)=>{tries.Clear();gaveUp=false;again();});
 var watch=new System.Windows.Forms.Timer{Interval=2000};
 watch.Tick+=(s,e)=>{if(gaveUp||!server.HasExited)return;
 tries.RemoveAll(t=>t<DateTime.Now.AddMinutes(-5));
 if(tries.Count>=3){gaveUp=true;tray.ShowBalloonTip(10000,"INKFRAME","ระบบเบื้องหลังหยุดซ้ำหลายครั้ง อย่าเพิ่งปิดหน้าที่วาดอยู่ คลิกขวาไอคอนนี้แล้วเลือกเริ่มใหม่",ToolTipIcon.Error);return;}
 tries.Add(DateTime.Now);again();};
 menu.Items.Add("ปิด INKFRAME และ AI",null,(s,e)=>Application.Exit());
 tray.ContextMenuStrip=menu;tray.DoubleClick+=(s,e)=>Open();tray.Visible=true;
 Open();watch.Start();Application.Run();watch.Stop();tray.Visible=false;
 }
 return 0;
 }catch(Exception e){if(!test)MessageBox.Show(e.Message,"INKFRAME");else File.WriteAllText(@"E:\INKFRAME-Studio\Workspace\v058-check.log",e.ToString());return 1;}
 finally{Stop();}
 }}
}
