import React, { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, Building2, ChevronDown, ChevronLeft, FileCheck2, FileText, Home, LogOut, Map, Menu, Plus, Search, ShieldCheck, Users, X, Wallet, RefreshCw, ClipboardList, Eye, Pencil, Trash2, KeyRound, PanelLeftClose, PanelLeftOpen, MapPin, Database, CalendarDays } from "lucide-react";
import { Calendar } from "react-multi-date-picker";
import DateObject from "react-date-object";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import "react-multi-date-picker/styles/colors/purple.css";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import "./app.css";
import Swal from "sweetalert2";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { alertError, alertOutcome, alertSuccess, confirmAction } from "./utils/alerts";
import { ageInYears, isSanaRegistered, legalIdError, MIN_AGE, mobileError, nationalCodeError, personIdError, postalCodeError } from "./utils/validate";
import { api, asciiDigits, DATA_CHANGED_EVENT, getApiBase, getSession, json, saveSession, toGregorianDate, User } from "./services/api";

type ServiceKey = "maps" | "claims" | "action-certificates";
type RecordItem = Record<string, any>;
const services: { key: ServiceKey; title: string; short: string; icon: any; singular: string }[] = [
  { key: "claims", title: "درج ادعا", short: "درج ادعا", icon: ClipboardList, singular: "ادعا" },
  { key: "action-certificates", title: "درج گواهی اقدام ", short: "گواهی اقدام", icon: FileCheck2, singular: "گواهی اقدام" },
  { key: "maps", title: "تهیه نقشه ثبتی", short: "نقشه ثبتی", icon: Map, singular: "نقشه" },
];
const roleLabels: Record<string,string> = { admin:"مدیر سامانه", operator:"کارمند کارگزاری", applicant:"متقاضی", legal_expert:"کارشناس ثبتی و حقوقی", surveyor:"کارشناس نقشه‌بردار", org_auditor:"ناظر سازمان ثبت" };
const statusLabels: Record<string,string> = { draft:"پیش‌نویس", expert_review:"در انتظار نظر کارشناس", expert_rejected:"نمایندگی احراز نشد", returned:"بازگشت داده‌شده", awaiting_consent:"در انتظار رضایت متقاضی", surveying:"در حال نقشه‌برداری", awaiting_applicant_approval:"در انتظار تأیید متقاضی", stage3:"تکمیل مرحله سه", awaiting_gov_fee:"در انتظار حقوق دولتی", completed:"تکمیل شده", cancelled:"لغو شده" };
const eventLabels: Record<string,string> = { created:"پرونده ایجاد شد",stage1_updated:"اطلاعات اولیه ویرایش شد",paid:"پرداخت ثبت شد",refunded:"وجه عودت داده شد",sent_to_expert:"به کارشناس ارجاع شد",expert_verified:"نمایندگی احراز شد",expert_rejected:"نمایندگی احراز نشد",org_returned:"برای اصلاح بازگشت داده شد",consent_requested:"درخواست رضایت ارسال شد",consent_resent:"رمز رضایت دوباره ارسال شد",consent_verified:"رضایت متقاضی تأیید شد",surveyor_checked_in:"حضور نقشه‌بردار ثبت شد",surveyor_check_in_failed:"احراز حضور ناموفق بود",survey_submitted:"نقشه‌برداری ثبت شد",map_approved_by_applicant:"نقشه توسط متقاضی تأیید شد",map_rejected_by_applicant:"نقشه برای اصلاح برگشت خورد",final_cost_set:"هزینه نهایی تعیین شد",stage3_submitted:"اطلاعات مرحله سه ثبت شد",org_returned_stage3:"مرحله سه برای اصلاح بازگشت داده شد",gov_fee_required:"پرداخت حقوق دولتی لازم است",guidance_provided:"راهنمایی ثبتی ثبت شد",completed:"پرونده تکمیل شد",cancelled:"پرونده لغو شد" };
const labelMap: Record<string,string> = { principal:"اصیل",natural_rep:"نماینده قانونی شخص حقیقی",legal_rep:"نماینده قانونی شخص حقوقی",land:"زمین",apartment:"آپارتمان",villa:"ویلایی",garden:"باغ",shop:"مغازه",other:"سایر",residential:"مسکونی",commercial:"تجاری",office:"اداری",agricultural:"کشاورزی",industrial:"صنعتی",land_and_building:"عرصه و اعیان",building:"اعیان",ownership:"مالکیت عین",easement:"حق ارتفاق",usufruct:"حق انتفاع",benefits_ownership:"مالکیت منافع",active:"فعال",suspended:"غیرفعال",document_upload:"بارگذاری سند",legal_db_inquiry:"استعلام پایگاه حقوقی",verified:"احراز شد",not_verified:"احراز نشد",natural:"حقیقی",legal:"حقوقی",expert:"کارشناس",ai:"ابزار هوش مصنوعی" };
const label = (v: any) => labelMap[String(v)] || statusLabels[String(v)] || eventLabels[String(v)] || roleLabels[String(v)] || String(v ?? "—");
const displayValue = (v:any):string => v == null || v === "" ? "—" : typeof v === "boolean" ? (v ? "بله" : "خیر") : Array.isArray(v) ? v.map(displayValue).join("، ") : typeof v === "object" ? Object.values(v).map(displayValue).join("، ") : faText(label(v));
const money = (v: any) => `${new Intl.NumberFormat("fa-IR").format(Number(v || 0))} ریال`;
const dateLabel = (v: any) => v ? new Intl.DateTimeFormat("fa-IR-u-ca-persian", { dateStyle:"medium", timeZone:"Asia/Tehran" }).format(new Date(v)) : "—";
const ISO_DATE = /\b(\d{4}-\d{2}-\d{2})(?:[T ][\d:.]+(?:Z|[+-]\d{2}:?\d{2})?)?\b/g;
const shamsi = (v: any) => { const d = new Date(v); return isNaN(d.getTime()) ? String(v) : new Intl.DateTimeFormat("fa-IR-u-ca-persian", { year:"numeric", month:"2-digit", day:"2-digit", timeZone:"Asia/Tehran" }).format(d); };
const faText = (s: any) => String(s ?? "").replace(ISO_DATE, (_m, d) => shamsi(d));
const fieldLabels: Record<string,string> = { applicant:"متقاضی", nationalCode:"کد ملی", birthDate:"تاریخ تولد", mobile:"شماره تلفن همراه", role:"سمت متقاضی", sanaRegistered:"وضعیت ثبت نام متقاضی در سامانه ثنا قوه قضاییه", representation:"نمایندگی", verificationMethod:"نحوه احراز نمایندگی", principalNationalCode:"کد ملی اصیل", principalBirthDate:"تاریخ تولد اصیل", legalNationalId:"شناسه ملی شخص حقوقی", establishmentDate:"تاریخ تأسیس شخص حقوقی", document:"سند نمایندگی", date:"تاریخ", fileId:"تصویر سند نمایندگی", officialDocId:"شناسه سند رسمی نمایندگی", verificationCode:"رمز تصدیق", expertNationalCode:"کد ملی کارشناس امور ثبتی و حقوقی", deceased:"متوفی", deathDate:"تاریخ فوت مدعی", isClaimantDeceased:"آیا مدعی فوت شده است؟", claimTrackingCode:"کد رهگیری درج ادعا", mapTrackingCode:"کد رهگیری نقشه", postalCode:"کد پستی", claimType:"نوع ادعا", informedOfNote5:"اعلام اطلاع متقاضی از مفاد تبصره ۵ ماده ۱۰ قانون", easement:"حق ارتفاق", registry:"اطلاعات ثبتی", unit:"واحد ثبتی", section:"بخش ثبتی", district:"ناحیه ثبتی", mainPlate:"پلاک اصلی ثبتی", subPlate:"پلاک فرعی ثبتی", separatedFrom:"مفروز از", dominantClaimTrackingCode:"کد رهگیری ثبت ادعای مالکیت عین یا منافع یا حق انتفاع ملک صاحب حق", isOfficialOwnerOfDominant:"آیا مدعی مالک رسمی ملک صاحب حق ارتفاق است؟", province:"استان", county:"شهرستان", city:"شهر/روستا", location:"مختصات جغرافیایی یک نقطه از ملک", lat:"عرض جغرافیایی", lng:"طول جغرافیایی", address:"نشانی ملک", propertyType:"نوع ملک", approximateArea:"مساحت تقریبی ملک", usage:"کاربری ملک", ownershipType:"نوع مالکیت", hasBuildings:"آیا ملک اعیانی دارد؟", annexCount:"تعداد منضمات (از قبیل پارکینگ و انباری)", grantAccess:"آیا متقاضی درخواست اعطای دسترسی اشخاص دیگر به نقشه را دارد؟", accessList:"لیست کد ملی و یا شناسه ملی اشخاصی که قرار است به نقشه دسترسی داشته باشد", surveyorNationalCode:"کد ملی کارشناس نقشه برداری", otp:"رمز یکبارمصرف", password:"رمز عبور", phone:"شماره تلفن", firstName:"نام", lastName:"نام خانوادگی", reason:"علت", amount:"مبلغ", finalAmount:"هزینه نهایی", reference:"شناسه پرداخت", notes:"توضیحات", opinion:"نظر کارشناس" };
const fieldLabel = (path: string) => String(path || "").split(/[.[\]]+/).filter(Boolean).map(p => /^\d+$/.test(p) ? `ردیف ${new Intl.NumberFormat("fa-IR").format(Number(p)+1)}` : fieldLabels[p] || p).join(" ‹ ");
const msgOf = (e: any) => faText(e?.message || "ارتباط با سرور برقرار نشد. آدرس API و وضعیت بک‌اند را بررسی کنید.");
const errorFields = (e: any) => (e?.errors || []).map((x: any) => { const f = fieldLabel(x.field || x.path || ""); const m = faText(x.message || x.msg || "اطلاعات نامعتبر است"); return f ? `${f}: ${m}` : m; }).filter(Boolean);
const clean = (obj: Record<string, any>) => Object.fromEntries(Object.entries(obj).filter(([,v]) => v !== "" && v !== undefined));

export default function App() {
  const [session, setSession] = useState(getSession());
  const [active, setActive] = useState("overview");
  const [mobileNav, setMobileNav] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => localStorage.getItem("sabt-sidebar-collapsed") === "true");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [changePassword, setChangePassword] = useState(Boolean(getSession()?.user?.mustChangePassword));
  const [openRecord, setOpenRecord] = useState<RecordItem|null>(null);
  const [editRecord, setEditRecord] = useState<RecordItem|null>(null);
  const [createService, setCreateService] = useState<ServiceKey|null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [query, setQuery] = useState("");
  const [baseCats, setBaseCats] = useState<{key:string;title:string}[]>([]);
  const [baseCat, setBaseCat] = useState("");
  const [baseOpen, setBaseOpen] = useState(true);
  const user = session?.user as User|undefined;
  const role = user?.role || "";
  const canAdmin = role === "admin";
  const toastIt = (s: string) => { alertSuccess(faText(s)); };
  useEffect(() => { const f = () => { setSession(null); }; window.addEventListener("sabt:unauthorized", f); return () => window.removeEventListener("sabt:unauthorized", f); }, []);
  useEffect(() => { let done=false; fetch(`${getApiBase()}/health`).then(r=>r.ok?r.json():Promise.reject()).then(()=>!done&&setApiOnline(true)).catch(()=>!done&&setApiOnline(false)); return ()=>{done=true}; }, [refreshKey]);
  const signOut = async () => { try { await api("/api/auth/logout", json("POST")); } catch {} saveSession(null); setSession(null); setActive("overview"); };
  const refresh = () => setRefreshKey(x=>x+1);
  useEffect(() => {
    if (!session || !BASE_INFO_ROLES.includes(session.user?.role || "")) { setBaseCats([]); return; }
    let live = true;
    api<any>("/api/base-info").then(d => { if (!live) return; const list = (d.categories || []).map((c: any) => ({ key: c.key, title: c.title })); setBaseCats(list); setBaseCat(cur => cur || list[0]?.key || ""); }).catch(() => {});
    return () => { live = false; };
  }, [session]);
  // بروزرسانی خودکار: بعد از هر عملیات، هنگام برگشت به صفحه، و هر ۱۵ ثانیه (فقط وقتی صفحه دیده می‌شود)
  useEffect(() => {
    if (!session) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => setRefreshKey(x => x + 1), 250); };
    const onVisible = () => { if (document.visibilityState === "visible") soon(); };
    window.addEventListener(DATA_CHANGED_EVENT, soon);
    window.addEventListener("focus", soon);
    document.addEventListener("visibilitychange", onVisible);
    const poll = setInterval(() => { if (document.visibilityState === "visible") setRefreshKey(x => x + 1); }, 15000);
    return () => { if (timer) clearTimeout(timer); clearInterval(poll); window.removeEventListener(DATA_CHANGED_EVENT, soon); window.removeEventListener("focus", soon); document.removeEventListener("visibilitychange", onVisible); };
  }, [session]);
  const toggleSidebar = () => setSidebarCollapsed(current => { const next = !current; localStorage.setItem("sabt-sidebar-collapsed", String(next)); return next; });
  const navItems = useMemo(() => {
    // ترتیب منو: اطلاعات پایه، نمای کلی، درج ادعا، درج گواهی اقدام، تهیه نقشه ثبتی، سپس منوهای فقط مدیر
    const list: {id:string; title:string; icon:any}[] = [];
    if (BASE_INFO_ROLES.includes(role)) list.push({id:"base-info",title:"اطلاعات پایه",icon:Database});
    list.push({id:"overview",title:"نمای کلی",icon:Home}, ...services.map(s=>({id:s.key,title:s.title,icon:s.icon})));
    if (canAdmin) list.push(
      {id:"simulator",title:"شبیه‌ساز سازمان",icon:ShieldCheck},
      {id:"users",title:"مدیریت کاربران",icon:Users},
      {id:"tariffs",title:"تعرفه خدمات",icon:Wallet},
      {id:"logs",title:"گزارش‌های سامانه",icon:Activity},
      {id:"docs",title:"راهنما و مستندات",icon:FileText},
    );
    return list;
  }, [canAdmin, role]);
  const heading = navItems.find(x=>x.id===active)?.title || "نمای کلی";
  const pageTitle = active === "overview" ? "نمای کلی پرونده‌ها" : services.find(s=>s.key===active)?.title || heading;
  const isService = services.some(s=>s.key===active);
  return <div className="registry" dir="rtl">
    <aside className={`sidebar ${mobileNav?"open":""} ${sidebarCollapsed?"collapsed":""}`}>
      <div className="brand"><div className="brand-icon"><ShieldCheck size={23}/></div><div><b>ثبت‌یار</b><small>سامانه مدیریت املاک</small></div><button className="close-menu" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="office"><span className="office-icon"><Building2 size={18}/></span><span><b>کارگزاری ثبت اسناد</b><small>{user?.fullName || `${user?.firstName || ""} ${user?.lastName || ""}`}</small></span><ChevronDown size={16}/></div>
      <div className="nav-caption">سامانه ثبت رسمی</div><nav>{navItems.map(({id,title,icon:Icon})=>id==="base-info"&&baseCats.length?<div key={id} className="nav-group"><button className={`nav-link ${active===id?"selected":""} ${baseOpen?"expanded":""}`} aria-expanded={baseOpen} onClick={()=>{setActive(id);setBaseOpen(o=>active!==id?true:!o)}}><Icon size={18}/><span>{title}</span><ChevronDown size={15} className="nav-caret"/></button>{baseOpen&&<div className="nav-sub" role="group" aria-label="دسته‌های اطلاعات پایه">{baseCats.map(c=><button key={c.key} title={c.title} className={`${active===id&&baseCat===c.key?"selected":""} ${c.title.length>24?"long":""}`} onClick={()=>{setActive(id);setBaseCat(c.key);setMobileNav(false)}}>{c.title}</button>)}</div>}</div>:<button key={id} className={`nav-link ${active===id?"selected":""}`} onClick={()=>{setActive(id);setMobileNav(false)}}><Icon size={18}/><span>{title}</span></button>)}</nav>
      <div className="sidebar-bottom"><div className="api-chip"><i className={apiOnline?"online":apiOnline===false?"offline":""}/><span>{apiOnline===true?"API در دسترس":apiOnline===false?"API قطع است":"در حال بررسی اتصال"}</span></div><div className="user"><div className="avatar">{user?.firstName?.slice(0,1)||"؟"}</div><span><b>{user?.fullName || `${user?.firstName||""} ${user?.lastName||""}`}</b><small>{roleLabels[role] || "کاربر"}</small></span><button className="ghost-icon" onClick={signOut} title="خروج"><LogOut size={17}/></button></div></div>
    </aside>
    {mobileNav&&<button className="scrim" onClick={()=>setMobileNav(false)} aria-label="بستن منو"/>}
    <main className={`main ${sidebarCollapsed?"sidebar-collapsed":""}`}><header className="topbar"><div className="crumb"><button className="sidebar-toggle" onClick={toggleSidebar} title={sidebarCollapsed?"باز کردن نوار کناری":"بستن نوار کناری"} aria-label={sidebarCollapsed?"باز کردن نوار کناری":"بستن نوار کناری"}>{sidebarCollapsed?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}</button><button className="menu-btn" onClick={()=>setMobileNav(true)}><Menu/></button><span>سامانه ثبت رسمی</span><ChevronLeft size={15}/><b>{isService?<><span className="service-title-desktop">{pageTitle}</span><span className="service-title-mobile">{pageTitle}</span></>:pageTitle}</b></div><div className="top-actions"><span className="secure"><i className={apiOnline?"":"offline"}/> {apiOnline?"اتصال API برقرار است":"وضعیت اتصال"}</span><button className="icon-btn" onClick={refresh} title="بروزرسانی"><RefreshCw size={18}/></button><div className="date">{new Intl.DateTimeFormat("fa-IR-u-ca-persian",{weekday:"long",day:"numeric",month:"long",year:"numeric",timeZone:"Asia/Tehran"}).format(new Date())}</div></div></header>
      <div className="content">{!session ? <LoginPanel onLogin={s=>{saveSession(s);setSession(s);setChangePassword(Boolean(s.user?.mustChangePassword));refresh()}}/> : changePassword ? <PasswordPanel onDone={u=>{const next={...session,user:u};saveSession(next);setSession(next);setChangePassword(false);toastIt("رمز عبور با موفقیت تغییر کرد")}}/> : active==="overview" ? <Overview sessionRole={role} onNavigate={setActive} refreshKey={refreshKey} onEdit={setEditRecord}/> : isService ? <ServiceWorkspace service={active as ServiceKey} query={query} setQuery={setQuery} refreshKey={refreshKey} refresh={refresh} open={setOpenRecord} edit={setEditRecord} create={()=>setCreateService(active as ServiceKey)} toast={toastIt}/> : active==="base-info" ? <BaseInfoWorkspace refreshKey={refreshKey} canWrite={["admin","operator"].includes(role)} category={baseCat} onCategory={setBaseCat}/> : active==="simulator" ? <SimulatorWorkspace refreshKey={refreshKey} canWrite={role==="admin"}/> : active==="docs" ? <DocsWorkspace refreshKey={refreshKey}/> : active==="users" ? <UsersWorkspace refreshKey={refreshKey} toast={toastIt}/> : active==="tariffs" ? <TariffsWorkspace refreshKey={refreshKey} toast={toastIt}/> : active==="logs" ? <LogsWorkspace refreshKey={refreshKey}/> : <Overview sessionRole={role} onNavigate={setActive} refreshKey={refreshKey} onEdit={setEditRecord}/>}</div>
      <footer className="app-footer"><a href="https://havir.ir" target="_blank" rel="noopener noreferrer">طراحی شده توسط شرکت هوشمند پرداز هاویر</a></footer>
    </main>
    {openRecord&&<RecordModal refreshKey={refreshKey} record={openRecord} service={services.find(s=>s.key===serviceNav(openRecord.type))||services.find(s=>s.key===active)||services[0]} role={role} onClose={()=>setOpenRecord(null)} onEdit={()=>{setEditRecord(openRecord);setOpenRecord(null)}} onChanged={(r)=>{setOpenRecord(r);refresh()}} toast={toastIt}/>}
    {createService&&<RequestForm service={createService} onClose={()=>setCreateService(null)} onSaved={r=>{setCreateService(null);refresh();if(r)setOpenRecord(r)}}/>}
    {editRecord&&<RequestForm service={serviceNav(editRecord.type) as ServiceKey} record={editRecord} onClose={()=>setEditRecord(null)} onSaved={r=>{setEditRecord(null);refresh();if(r)setOpenRecord(r)}}/>}
  </div>;
}

function LoginPanel({onLogin}:{onLogin:(s:any)=>void}) {
  const [mode,setMode]=useState<"password"|"otp"|"verify"|"mfa">("password");
  const [login,setLogin]=useState(""); const [password,setPassword]=useState(""); const [code,setCode]=useState("");
  const [mfaToken,setMfaToken]=useState(""); const [mfaMessage,setMfaMessage]=useState("");
  const [loading,setLoading]=useState(false); const [error,setError]=useState(""); const [devCode,setDevCode]=useState("");
  const finishLogin=(d:any)=>{if(!d.token||!d.sessionToken||!d.user)throw new Error("پاسخ ورود کامل نیست؛ نشست ایجاد نشد.");onLogin({token:d.token,sessionToken:d.sessionToken,user:d.user});};
  const submit=async(e:FormEvent)=>{e.preventDefault();setError("");setLoading(true);try{
    if(mode==="password"){
      const d=await api<any>("/api/auth/login",json("POST",{username:asciiDigits(login.trim()),password}));
      if(d.mfaRequired){setMfaToken(d.mfaToken||"");setMfaMessage(d.message||"برای ادامه، کد دومرحله‌ای را وارد کنید.");setDevCode(d.devCode||"");setCode("");setMode("mfa");return;}
      finishLogin(d);return;
    }
    if(mode==="mfa"){
      const d=await api<any>("/api/auth/mfa/verify",json("POST",{mfaToken,code:asciiDigits(code)}));
      finishLogin(d);return;
    }
    if(mode==="otp"){
      const isEmail=login.includes("@");const d=await api<any>("/api/auth/send-code",json("POST",isEmail?{email:login.trim()}:{phone:asciiDigits(login.trim())}));
      setDevCode(d.code||"");setMode("verify");return;
    }
    const d=await api<any>("/api/auth/verify",json("POST",login.includes("@")?{email:login.trim(),code:asciiDigits(code)}:{phone:asciiDigits(login.trim()),code:asciiDigits(code)}));
    finishLogin(d);
  }catch(e:any){const message=e instanceof TypeError?(getApiBase()?`اتصال به سرور (${getApiBase()}) برقرار نشد. مطمئن شوید بک‌اند اجراست.`:"اتصال به سرور برقرار نشد. مطمئن شوید بک‌اند اجراست (docker compose up -d در پوشه Backend/BackEnd)."):msgOf(e);setError([message,...errorFields(e)].join(" · "));}finally{setLoading(false)}};
  const isCodeStep=mode==="verify"||mode==="mfa";
  return <section className="modal-backdrop login-view"><div className="modal login-card" role="dialog" aria-modal="true"><span className="login-mark"><ShieldCheck size={26}/></span><h1>{mode==="mfa"?"تأیید دومرحله‌ای":"ورود به سامانه ثبت‌یار"}</h1><p>{mode==="mfa"?mfaMessage:"حساب کاربری باید توسط مدیر سامانه ایجاد شده باشد."}</p><form onSubmit={submit}>{!isCodeStep&&<label>{login.includes("@")?"ایمیل":"شماره همراه، ایمیل یا کد ملی"}<input autoFocus required value={login} onChange={e=>setLogin(e.target.value)} placeholder="مثال: ۰۹۱۲۱۲۳۴۵۶۷"/></label>}{mode==="password"&&<label>رمز عبور<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password"/></label>}{isCodeStep&&<><label>{mode==="mfa"?"کد پیامکی دومرحله‌ای":"کد یکبارمصرف"}<input autoFocus required inputMode="numeric" maxLength={6} value={code} onChange={e=>setCode(e.target.value)} placeholder="کد ۶ رقمی"/></label>{devCode&&<div className="inline-note">کد محیط توسعه: <b>{devCode}</b></div>}</>}{error&&<div className="error-box">{error}</div>}<button className="primary" disabled={loading}>{loading?"در حال بررسی…":isCodeStep?"تأیید و ورود":"ورود"}</button></form><button className="text-button" onClick={()=>{setError("");setDevCode("");setMfaToken("");setMode(mode==="password"?"otp":"password")}}>{mode==="password"?"ورود با رمز یکبارمصرف":"بازگشت به ورود با رمز عبور"}</button></div></section>;
}
function PasswordPanel({onDone}:{onDone:(u:User)=>void}) { const [current,setCurrent]=useState("");const [next,setNext]=useState("");const [err,setErr]=useState("");const [busy,setBusy]=useState(false);const submit=async(e:FormEvent)=>{e.preventDefault();setErr("");setBusy(true);try{const d=await api<any>("/api/auth/change-password",json("POST",{...(current?{currentPassword:current}:{}),newPassword:next}));onDone(d.user||{...getSession()?.user,mustChangePassword:false});}catch(e:any){setErr([msgOf(e),...errorFields(e)].join(" · "));}finally{setBusy(false)}};return <section className="modal-backdrop login-view"><div className="modal login-card"><span className="login-mark"><KeyRound/></span><h1>تغییر رمز عبور</h1><p>برای ادامه کار، رمز موقت خود را تغییر دهید.</p><form onSubmit={submit}><label>رمز فعلی (اگر دارید)<input type="password" value={current} onChange={e=>setCurrent(e.target.value)}/></label><label>رمز جدید<input type="password" required minLength={8} value={next} onChange={e=>setNext(e.target.value)} autoComplete="new-password"/></label>{err&&<div className="error-box">{err}</div>}<button className="primary" disabled={busy}>ثبت رمز جدید</button></form></div></section> }

function Overview({sessionRole,onNavigate,refreshKey,onEdit}:{sessionRole:string;onNavigate:(s:string)=>void;refreshKey:number;onEdit:(r:RecordItem)=>void}) {
  const [counts,setCounts]=useState({total:0,completed:0,pending:0}); const [recent,setRecent]=useState<RecordItem[]>([]); const [error,setError]=useState("");
  useEffect(()=>{let live=true;Promise.all(services.map(s=>api<any>(`/api/${s.key}?page=1&pageSize=10`))).then(data=>{if(!live)return;const items=data.flatMap(d=>d.items||[]);setRecent(items.slice(0,7));setCounts({total:data.reduce((a,d)=>a+(d.pagination?.total||0),0),completed:items.filter(x=>x.status==="completed").length,pending:items.filter(x=>!['completed','cancelled','expert_rejected'].includes(x.status)).length});setError("")}).catch(e=>live&&setError(msgOf(e)));return()=>{live=false}},[refreshKey]);
  return <><section className="welcome"><div><div className="eyebrow"><span/> سامانه جامع ثبت و پیگیری املاک</div><h1>نمای کلی پرونده‌های املاک</h1><p>درخواست‌ها، نقشه‌ها و گواهی‌های اقدام را مستقیماً از سامانه پیگیری کنید.</p></div><button className="primary" onClick={()=>onNavigate("claims")}><Plus size={18}/> ثبت درخواست</button></section><section className="hero"><div className="hero-copy"><span className="hero-label"><ShieldCheck size={15}/> ماده ۱۰ قانون الزام به ثبت رسمی</span><h2>ثبت شفاف، پیگیری مطمئن</h2><p>ثبت درخواست، مدیریت مراحل و پیگیری نتیجه در یک پنل متصل به API کارگزاری.</p><button onClick={()=>onNavigate("maps")}>تهیه نقشه ثبتی <ArrowLeft size={15}/></button></div><div className="hero-art"><div className="sun"/><div className="map-lines"/><div className="building"><div/><div/><div/><div/><div/><div/></div><div className="pin"><Map size={19}/></div><div className="plot-tag"><span/> پرونده‌های متصل به سامانه</div></div></section><section className="stats"><Stat icon={FileText} caption="کل درخواست‌ها" value={counts.total}/><Stat icon={Activity} caption="در جریان بررسی" value={counts.pending}/><Stat icon={FileCheck2} caption="تکمیل‌شده در صفحه" value={counts.completed}/><Stat icon={ShieldCheck} caption="وضعیت API" value="متصل"/></section><section className="records"><div className="records-head"><div><h2>آخرین پرونده‌ها</h2><p>داده‌ها از سه سرویس API دریافت می‌شوند.</p></div><button className="secondary" onClick={()=>onNavigate("claims")}>رفتن به فهرست‌ها <ArrowLeft size={15}/></button></div>{error?<ErrorBox text={error}/>:<RecordsTable rows={recent} onOpen={r=>onNavigate(serviceNav(r.type))} onEdit={onEdit}/>}</section></>;
}
function Stat({icon:Icon,caption,value}:{icon:any;caption:string;value:any}){return <article><span className="stat-icon blue"><Icon size={19}/></span><div><small>{caption}</small><b>{typeof value==="number"?new Intl.NumberFormat("fa-IR").format(value):value}</b><em className="neutral">از داده‌های API</em></div></article>}
function serviceNav(type:string):ServiceKey{if(["map","maps"].includes(type))return "maps";if(["claim","claims"].includes(type))return "claims";return "action-certificates"}

function ServiceWorkspace({service,query,setQuery,refreshKey,refresh,open,edit,create,toast}:{service:ServiceKey;query:string;setQuery:(s:string)=>void;refreshKey:number;refresh:()=>void;open:(r:RecordItem)=>void;edit:(r:RecordItem)=>void;create:()=>void;toast:(s:string)=>void}) {
  const meta=services.find(s=>s.key===service)||services[0];const [rows,setRows]=useState<RecordItem[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [status,setStatus]=useState("");const [page,setPage]=useState(1);const [pagination,setPagination]=useState<any>({});
  useEffect(()=>{setRows([])},[service]); // با تغییر خدمت، فهرست خدمت قبلی نمایش داده نشود
  useEffect(()=>{let live=true;setLoading(true);const p=new URLSearchParams({page:String(page),pageSize:"20"});if(query.trim())p.set("search",query.trim());if(status)p.set("status",status);api<any>(`/api/${service}?${p}`).then(d=>{if(!live)return;setRows(d.items||[]);setPagination(d.pagination||{});setError("")}).catch(e=>live&&setError(msgOf(e))).finally(()=>live&&setLoading(false));return()=>{live=false}},[service,query,status,page,refreshKey]);
  const pages=Math.max(1,pagination.totalPages||Math.ceil((pagination.total||0)/20));
  return <><section className="welcome"><div><div className="eyebrow"><span/> پرونده‌های متصل به API</div><h1 className="service-page-title">{service==="claims"?<><span className="service-title-desktop">{meta.title}</span><span className="service-title-mobile">{meta.title}</span></>:meta.title}</h1><p>ثبت، جستجو، مشاهده جزئیات و مدیریت مراحل درخواست‌های {meta.singular}.</p></div><button className="primary" onClick={create}><Plus size={18}/> ثبت {meta.singular} جدید</button></section><section className="records"><div className="records-head"><div><h2>فهرست درخواست‌ها</h2><p>{new Intl.NumberFormat("fa-IR").format(pagination.total||0)} پرونده در سامانه</p></div><div className="record-tools"><label className="search"><Search size={16}/><input value={query} onChange={e=>{setPage(1);setQuery(e.target.value)}} placeholder="شماره درخواست، کد ملی یا رهگیری"/></label><select className="filter-select" value={status} onChange={e=>{setPage(1);setStatus(e.target.value)}}><option value="">همه وضعیت‌ها</option>{Object.entries(statusLabels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button className="icon-btn" title="بروزرسانی" onClick={refresh}><RefreshCw size={17}/></button></div></div>{error?<ErrorBox text={error}/>:loading&&!rows.length?<Loading/>:<RecordsTable rows={rows} onOpen={open} onEdit={edit} toast={toast}/>}<Pagination page={page} pages={pages} onChange={setPage} total={pagination.total||0}/></section></>;
}
type ResponsiveTableColumn<T> = { label:string; render:(row:T)=>React.ReactNode };
function ResponsiveTable<T>({rows,columns,rowKey,emptyText}:{rows:T[];columns:ResponsiveTableColumn<T>[];rowKey:(row:T,index:number)=>React.Key;emptyText?:string}){
  const [expanded,setExpanded]=useState<Set<React.Key>>(new Set());
  const toggle=(key:React.Key)=>setExpanded(current=>{const next=new Set(current);if(next.has(key))next.delete(key);else next.add(key);return next});
  return <div className="table-scroll responsive-table-wrap"><table className="responsive-table"><thead><tr>{columns.map((column,index)=><th key={index}>{column.label}</th>)}<th className="responsive-expand-head"><span className="sr-only">جزئیات</span></th></tr></thead><tbody>
    {rows.map((row,index)=>{const key=rowKey(row,index);const isExpanded=expanded.has(key);return <React.Fragment key={key}><tr>{columns.map((column,columnIndex)=><td key={columnIndex} data-label={column.label} className={columnIndex>=3?"responsive-detail-cell":undefined}>{column.render(row)}</td>)}<td className="responsive-expand-cell">{columns.length>3&&<button type="button" className="responsive-expand-button" aria-label={isExpanded?"بستن جزئیات":"نمایش جزئیات بیشتر"} aria-expanded={isExpanded} onClick={()=>toggle(key)}><ChevronDown size={17}/></button>}</td></tr>{isExpanded&&columns.length>3&&<tr className="responsive-expand-row"><td colSpan={columns.length+1}><dl>{columns.slice(3).map((column,columnIndex)=><div key={columnIndex}><dt>{column.label}</dt><dd>{column.render(row)}</dd></div>)}</dl></td></tr>}</React.Fragment>})}
    {!rows.length&&emptyText&&<tr><td className="empty-cell" colSpan={columns.length+1}>{emptyText}</td></tr>}
  </tbody></table></div>;
}
function RecordsTable({rows,onOpen,onEdit,toast}:{rows:RecordItem[];onOpen:(r:RecordItem)=>void;onEdit?:(r:RecordItem)=>void;toast?:(s:string)=>void}) {
  const columns:ResponsiveTableColumn<RecordItem>[]=[
    {label:"شماره درخواست",render:r=><><b>{r.requestNumber||`#${r.id}`}</b><small className="table-sub">{r.serviceLabel||label(r.type)}</small></>},
    {label:"متقاضی",render:r=>r.applicant?.fullName||r.applicantUser?.fullName||r.applicantNationalCode||"—"},
    {label:"کد ملی",render:r=>r.applicantNationalCode||"—"},
    {label:"وضعیت",render:r=><span className={`status ${r.status==="completed"?"green":r.status==="returned"?"rose":"amber"}`}><i/>{r.statusLabel||label(r.status)}</span>},
    {label:"مبلغ قابل پرداخت",render:r=>money(r.dueAmount)},
    {label:"تاریخ ثبت",render:r=>dateLabel(r.createdAt)},
    {label:"عملیات",render:r=><div className="row-actions"><button className="secondary compact" onClick={()=>onOpen(r)}><Eye size={15}/> پرونده</button>{onEdit&&<button className="icon-btn" title={['draft','returned'].includes(r.status)?"ویرایش":"ویرایش فقط در وضعیت پیش‌نویس یا بازگشت‌داده‌شده مجاز است"} aria-label="ویرایش درخواست" disabled={!['draft','returned'].includes(r.status)} onClick={()=>onEdit(r)}><Pencil size={16}/></button>}</div>},
  ];
  return <ResponsiveTable rows={rows} columns={columns} rowKey={r=>r.id} emptyText={toast?"درخواستی با این فیلتر پیدا نشد.":"هنوز درخواستی ثبت نشده است."}/>;
}

function Pagination({page,pages,total,onChange}:{page:number;pages:number;total:number;onChange:(page:number)=>void}) {
  const current=Math.min(Math.max(1,page),Math.max(1,pages));
  const candidates=Array.from(new Set([1,pages,current-2,current-1,current,current+1,current+2].filter(n=>n>=1&&n<=pages))).sort((a,b)=>a-b);
  return <div className="pager pagination"><span>{new Intl.NumberFormat("fa-IR").format(total)} نتیجه · صفحه {new Intl.NumberFormat("fa-IR").format(current)} از {new Intl.NumberFormat("fa-IR").format(pages)}</span><div className="pagination-controls"><button className="secondary" disabled={current<=1} onClick={()=>onChange(current-1)}>قبلی</button><div className="pagination-pages">{candidates.map((n,index)=><React.Fragment key={n}>{index>0&&n-candidates[index-1]>1&&<span className="pagination-gap">…</span>}<button className={`page-number ${n===current?"active":""}`} aria-current={n===current?"page":undefined} onClick={()=>onChange(n)}>{new Intl.NumberFormat("fa-IR").format(n)}</button></React.Fragment>)}</div><button className="secondary" disabled={current>=pages} onClick={()=>onChange(current+1)}>بعدی</button></div></div>;
}

// ================= متن‌های سند الزامات (مو به مو) =================
const DOC_TEXT: Record<ServiceKey, { stage1: string; art6: string; art11: string; note11: string }> = {
  maps: {
    stage1: "مرحله یک- ارسال داده‌های اولیه از کارگزاری به ثبت",
    art6: "ماده ۶- کارگزاری، اقلام اطلاعاتی زیر را به سازمان ارسال می‌نماید:",
    art11: "ماده ۱۱- هزینه انجام این خدمت توسط کارگزاری (حداکثر به میزان تعرفه اعلامی سازمان) از متقاضی به صورت علی‌الحساب دریافت می‌شود.",
    note11: "تبصره- در صورت عدم امکان ارائه خدمت، تمامی هزینه‌های دریافتی، به جز هزینه بررسی اسناد نمایندگی توسط کارشناس (در صورت وجود) بلافاصله به متقاضی عودت می‌شود.",
  },
  claims: {
    stage1: "مرحله یک- ارسال داده‌های اولیه از کارگزاری به ثبت",
    art6: "ماده ۶- کارگزاری در آغاز فرایند، اقلام داده‌ای زیر را به سازمان ارسال می‌نماید:",
    art11: "ماده ۱۱- هزینه درج ادعا توسط کارگزاری (حداکثر به میزان تعرفه اعلامی سازمان) از متقاضی دریافت می‌شود.",
    note11: "تبصره- در صورت عدم امکان درج ادعا در سامانه موضوع ماده ۱۰ قانون، تمامی هزینه‌های دریافتی، به جز هزینه بررسی اسناد نمایندگی توسط کارشناس (در صورت وجود) بلافاصله به متقاضی عودت می‌شود.",
  },
  "action-certificates": {
    stage1: "مرحله یک- ارسال داده‌های اولیه از کارگزاری به ثبت",
    art6: "ماده ۶- کارگزاری مکلف است در آغاز فرایند، اقلام داده‌ای زیر را به سازمان ارسال نماید:",
    art11: "ماده ۱۱- هزینه درج گواهی اقدام توسط کارگزاری (حداکثر به میزان تعرفه اعلامی سازمان) از متقاضی دریافت می‌شود.",
    note11: "تبصره- در صورت عدم امکان درج گواهی اقدام در سامانه موضوع ماده ۱۰ قانون، تمامی هزینه‌های دریافتی، به جز هزینه بررسی اسناد نمایندگی توسط کارشناس (در صورت وجود) بلافاصله به متقاضی عودت می‌شود.",
  },
};
const NOTE = {
  nationalCode: "متقاضی باید دارای شرط سن قانونی (بالای ۱۸ سال) و در قید حیات باشد",
  mobile: "شماره تلفن باید در سامانه شاهکار به نام متقاضی ثبت شده باشد",
  sana: "متقاضی باید در سامانه ثنا ثبت نام کرده باشد.",
  postal: "باید با املاک و اسکان متقاضی منطبق باشد",
  note5: "متقاضی باید از مفاد تبصره مذکور مطلع باشد.",
  mapCode: "متقاضی باید جواز دسترسی به این نقشه را در سامانه مانا داشته باشد.",
  mapCodeFoot: "¹ در صورتی که نوع ادعا حق ارتفاق باشد، باید نقشه حق ارتفاق بارگذاری شود، نه نقشه ملک صاحب حق ارتفاق.",
  separatedFrom: "مدعی باید مالک رسمی ملک با این مشخصات ثبتی باشد.",
  dominantCode: "این کد رهگیری باید متعلق به مدعی باشد.",
  legalDb: "در صورتی که گزینه «استعلام پایگاه اطلاعات اشخاص حقوقی» انتخاب شود، باید متقاضی در پایگاه اطلاعات اشخاص حقوقی به عنوان نماینده شخص حقوقی ثبت شده باشد.",
  principalAlive: "اصیل باید در قید حیات باشد",
  expert: "کارشناس باید از افراد مجاز برای کارشناسی موضوع ماده ۴ دستورالعمل باشد.",
  surveyor: "کارشناس باید از افراد مجاز برای کارشناسی موضوع ماده ۵ دستورالعمل باشد و باید کد ملی وی در سامانه مانا ثبت شده باشد.",
  claimCode1: "ملاحظه ۱: نباید از تاریخ درج ادعا در سامانه بیش از دو سال گذشته باشد. در صورتی که متقاضی در نسخه آزمایشی سامانه درج ادعا کرده باشد مبدا زمانی دو سال از زمان راه‌اندازی رسمی، محاسبه خواهد شد.",
  claimCode2: "ملاحظه ۲: باید ادعای درج شده متعلق به متقاضی یا شخصی که متقاضی نماینده قانونی وی است، باشد.",
  heir: "متقاضی باید بر اساس گواهی انحصار وراثت (که از سازمان ثبت احوال استعلام می‌شود) یکی از وراث متوفی یا نماینده قانونی یکی از وراث باشد",
  deathDate: "در صورتی که مدعی فوت شده باشد، مهلت درج گواهی اقدام حداکثر پنج ماه از زمان فوت یا در سقف مهلت اقدام متوفی (هر کدام بیشتر باشد)، است.",
  principalFoot: "¹ در صورتی که مدعی فوت شده باشد و متقاضی یکی از وراث متوفی باشد در اینجا باید گزینه اصیل را انتخاب نماید.",
};
const ART = {
  map7: "ماده ۷- در صورتی که پاسخ سوال آیا متقاضی درخواست اعطای دسترسی اشخاص دیگر به نقشه را دارد؟ «بله» باشد، کارگزاری اقلام اطلاعاتی زیر را به سازمان ارسال می‌نماید:",
  claim7: "ماده ۷- در صورتی که نوع ادعا «حق ارتفاق» باشد، اقلام اطلاعاتی زیر به سازمان ارسال می‌شود:",
  claim7n1: "تبصره ۱- در صورتی که پاسخ سوال «بله» باشد، مشخصات ثبتی ملک صاحب حق در قالب اقلام اطلاعاتی ذیل به سازمان ارسال می‌شود:",
  claim7n2: "تبصره ۲- در صورتی که پاسخ سوال «خیر» باشد، قلم اطلاعاتی ذیل به سازمان ارسال می‌شود:",
  cert7: "ماده ۷- در صورتی که پاسخ سوال آیا مدعی فوت شده است؟ «بلی» باشد، قلم اطلاعاتی ذیل نیز به سازمان ارسال می‌شود:",
  art8: "ماده ۸- در صورتی که سمت متقاضی «نماینده قانونی شخص حقوقی» باشد، اقلام اطلاعاتی زیر به سازمان ارسال می‌شود:",
  art9: "ماده ۹- در صورتی که نحوه احراز نمایندگی «بارگذاری سند نمایندگی» باشد، اقلام اطلاعاتی زیر به سازمان ارسال می‌شود:",
  art10: "ماده ۱۰- در صورتی که سمت متقاضی «نماینده قانونی شخص حقیقی» باشد، اقلام اطلاعاتی زیر به سازمان ارسال می‌شود:",
  art12: "ماده ۱۲- در صورتی که سمت متقاضی «نماینده قانونی شخص حقیقی» باشد یا «نماینده قانونی شخص حقوقی» باشد و نحوه احراز نمایندگی «بارگذاری سند رسمی نمایندگی» باشد کارگزاری به منظور احراز نمایندگی، یک کارشناس امور ثبتی و حقوقی را تخصیص می‌دهد و اقلام اطلاعاتی ذیل را به سازمان ارسال می‌کند:",
  map13: "ماده ۱۳- کارگزاری یک کارشناس نقشه برداری برای تهیه نقشه مورد تقاضا تخصیص می‌دهد و قلم اطلاعاتی ذیل را به سازمان ارسال می‌کند:",
};
const YES_NO = [{ value: "true", label: "بله" }, { value: "false", label: "خیر" }];
const BALI_NO = [{ value: "true", label: "بلی" }, { value: "false", label: "خیر" }];
const boolStr = (v: any) => (v === true || v === "true" ? "true" : v === false || v === "false" ? "false" : "");
const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`);

/** پرونده ذخیره‌شده ← وضعیت فرم (برای ویرایش، همه اقلام از جمله نمایندگی و متوفی و مختصات) */
function recordToForm(record: RecordItem) {
  const s = record.stage1 || {};
  const rep = record.representation || {};
  return {
    applicant: {
      nationalCode: record.applicantNationalCode || "",
      mobile: record.applicantMobile || "",
      sanaRegistered: s.applicantSanaStatus ?? boolStr(record.applicantSanaRegistered),
      role: record.applicantRole || "",
      birthDate: s.applicantBirthDate || "",
    },
    representation: { ...rep, document: rep.document ? { ...rep.document } : undefined },
    expertNationalCode: s.expertNationalCode || "",
    // نقشه
    province: s.province || "", county: s.county || "", city: s.city || "",
    lat: s.location?.lat ?? "", lng: s.location?.lng ?? "",
    address: s.address || "", postalCode: s.postalCode || "",
    propertyType: s.propertyType || "", approximateArea: s.approximateArea ?? "", usage: s.usage || "", ownershipType: s.ownershipType || "",
    hasBuildings: boolStr(s.hasBuildings), annexCount: s.annexCount ?? "", grantAccess: boolStr(s.grantAccess),
    accessList: (s.accessList || []).join("، "), surveyorNationalCode: s.surveyorNationalCode || "",
    // ادعا
    informedOfNote5: boolStr(s.informedOfNote5), mapTrackingCode: s.mapTrackingCode || record.mapTrackingCode || "", claimType: s.claimType || "",
    isOfficialOwnerOfDominant: boolStr(s.easement?.isOfficialOwnerOfDominant), registry: { ...(s.easement?.registry || {}) },
    dominantClaimTrackingCode: s.easement?.dominantClaimTrackingCode || "",
    // گواهی اقدام
    isClaimantDeceased: boolStr(s.isClaimantDeceased), claimTrackingCode: s.claimTrackingCode || record.claimTrackingCode || "",
    deceasedNationalCode: s.deceased?.nationalCode || "", deathDate: s.deceased?.deathDate || "",
  };
}

function DocGroup({ title, intro, tone = "blue", children, foot }: { title?: string; intro?: string; tone?: string; children: React.ReactNode; foot?: string }) {
  return <section className={`doc-group tone-${tone}`}>{title && <h4 className="doc-group-title">{title}</h4>}{intro && <p className="doc-article">{intro}</p>}<div className="form-grid">{children}</div>{foot && <p className="doc-foot">{foot}</p>}</section>;
}

function RequestSection({ title, tone = "blue", children, foot }: { title: string; number?: string; tone?: string; children: React.ReactNode; foot?: string }) {
  return <section className={`request-form-group ${tone}-request-group`}>
    <header className="request-form-group-heading"><div><h3>{title}</h3></div></header>
    <div className="form-grid">{children}</div>
    {foot && <p className="doc-foot request-section-foot">{foot}</p>}
  </section>;
}

/** عنوان هزینه هر خدمت، عین ماده ۱۱ سند همان خدمت */
const FEE_LABEL: Record<ServiceKey, string> = {
  maps: "هزینه انجام این خدمت توسط کارگزاری",
  claims: "هزینه درج ادعا توسط کارگزاری",
  "action-certificates": "هزینه درج گواهی اقدام توسط کارگزاری",
};

const OUTCOME_UI: Record<string, { icon: "success" | "error" | "warning" | "info"; title: string }> = {
  consent: { icon: "success", title: "ثبت و به سازمان ارسال شد" },
  expert_review: { icon: "info", title: "ثبت شد و به کارشناس ارجاع شد" },
  returned: { icon: "error", title: "ثبت شد؛ سازمان درخواست را بازگشت داد" },
  payment_required: { icon: "warning", title: "ثبت شد؛ منتظر دریافت هزینه" },
};

function RequestForm({ service: requestedService, record, onClose, onSaved }: { service: ServiceKey | string; record?: RecordItem | null; onClose: () => void; onSaved: (r?: RecordItem) => void }) {
  const service = (services.some(s => s.key === requestedService) ? requestedService : serviceNav(String(requestedService))) as ServiceKey;
  const meta = services.find(s => s.key === service) || services[0];
  const T = DOC_TEXT[service];
  const [base, setBase] = useState<any>({});
  const [data, setData] = useState<Record<string, any>>(() => (record ? recordToForm(record) : { applicant: {}, representation: {}, registry: {} }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [apiErrors, setApiErrors] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [coordinateMode, setCoordinateMode] = useState<"map" | "manual">("map");
  const [paid, setPaid] = useState(false);
  const [payRef, setPayRef] = useState("");
  const idemKey = useMemo(() => newKey(), []); // یک کلید برای هر بار باز شدن فرم: کلیک دوباره، درخواست تکراری نمی‌سازد
  useEffect(() => { api<any>(`/api/${service}/base-info`).then(setBase).catch(e => setError(msgOf(e))); }, [service]);

  const set = (key: string, value: any) => setData(d => ({ ...d, [key]: value }));
  const app = data.applicant || {};
  const setApp = (key: string, value: any) => setData(d => ({ ...d, applicant: { ...(d.applicant || {}), [key]: value } }));
  const rep = data.representation || {};
  const setRep = (patch: any) => setData(d => ({ ...d, representation: { ...(d.representation || {}), ...patch } }));
  const setDoc = (patch: any) => setData(d => ({ ...d, representation: { ...(d.representation || {}), document: { ...(d.representation?.document || {}), ...patch } } }));
  const setReg = (k: string, v: any) => setData(d => ({ ...d, registry: { ...(d.registry || {}), [k]: v } }));
  const isLegal = app.role === "legal_rep";
  const isNatural = app.role === "natural_rep";
  const needsDoc = isNatural || (isLegal && rep.verificationMethod === "document_upload");
  const needsExpert = needsDoc;
  const opts = (key: string) => (base[key] || []).map((o: any) => (typeof o === "string" ? { value: o, label: label(o) } : o));
  const fee = Number(base.tariff?.amount || 0) + (needsExpert ? Number(base.tariff?.expertReviewFee || 0) : 0);
  const existingDocFile = rep.document?.fileId;
  const [showAll, setShowAll] = useState(false); // بعد از اولین تلاش ثبت، خطای «الزامی» هم نمایش داده می‌شود

  /** خطای هر فیلد؛ قالب نادرست همان لحظه، فیلد خالی بعد از تلاش ثبت */
  const errs = (() => {
    const e: Record<string, string> = {};
    const need = (key: string, value: any, label: string) => { if (showAll && (value === undefined || value === null || String(value).trim() === "")) e[key] = `${label} الزامی است`; };
    const put = (key: string, msg: string) => { if (msg) e[key] = msg; };
    // اطلاعات اولیه متقاضی
    need("applicant.nationalCode", app.nationalCode, "کد ملی متقاضی"); put("applicant.nationalCode", nationalCodeError(app.nationalCode, "کد ملی متقاضی"));
    if (service === "claims") {
      need("applicant.birthDate", app.birthDate, "تاریخ تولد متقاضی");
      if (app.birthDate && ageInYears(app.birthDate) < MIN_AGE) e["applicant.birthDate"] = NOTE.nationalCode;
      need("postalCode", data.postalCode, "کد پستی متقاضی");
    }
    need("applicant.mobile", app.mobile, "شماره تلفن همراه متقاضی"); put("applicant.mobile", mobileError(app.mobile));
    need("applicant.sanaRegistered", app.sanaRegistered, "وضعیت ثبت نام متقاضی در سامانه ثنا قوه قضاییه");
    if (app.sanaRegistered && !isSanaRegistered(app.sanaRegistered)) e["applicant.sanaRegistered"] = NOTE.sana;
    need("applicant.role", app.role, "سمت متقاضی");
    put("postalCode", postalCodeError(data.postalCode));
    // نمایندگی
    if (isLegal) {
      need("representation.legalNationalId", rep.legalNationalId, "شناسه ملی شخص حقوقی"); put("representation.legalNationalId", legalIdError(rep.legalNationalId));
      if (service === "claims") need("representation.establishmentDate", rep.establishmentDate, "تاریخ تأسیس شخص حقوقی");
      need("representation.verificationMethod", rep.verificationMethod, "نحوه احراز نمایندگی");
    }
    if (isNatural) {
      need("representation.principalNationalCode", rep.principalNationalCode, "کد ملی اصیل"); put("representation.principalNationalCode", nationalCodeError(rep.principalNationalCode, "کد ملی اصیل"));
      if (service === "claims") need("representation.principalBirthDate", rep.principalBirthDate, "تاریخ تولد اصیل");
    }
    if (needsDoc) {
      need("representation.document.date", rep.document?.date, "تاریخ تنظیم سند نمایندگی");
      if (showAll && !file && !existingDocFile) e["representation.document.fileId"] = `${isNatural ? "تصویر سند رسمی نمایندگی" : "تصویر سند نمایندگی"} الزامی است`;
    }
    if (needsExpert) { need("expertNationalCode", data.expertNationalCode, "کد ملی کارشناس امور ثبتی و حقوقی"); put("expertNationalCode", nationalCodeError(data.expertNationalCode, "کد ملی کارشناس")); }
    // درج ادعا
    if (service === "claims") {
      need("informedOfNote5", data.informedOfNote5, "اعلام اطلاع متقاضی از مفاد تبصره ۵ ماده ۱۰ قانون");
      if (data.informedOfNote5 === "false") e.informedOfNote5 = NOTE.note5;
      need("mapTrackingCode", data.mapTrackingCode, "کد رهگیری نقشه");
      need("claimType", data.claimType, "نوع ادعا");
      if (data.claimType === "easement") {
        need("isOfficialOwnerOfDominant", data.isOfficialOwnerOfDominant, "آیا مدعی مالک رسمی ملک صاحب حق ارتفاق است؟");
        if (data.isOfficialOwnerOfDominant === "true") (["unit", "section", "district", "mainPlate", "subPlate", "separatedFrom"] as const).forEach(k => need(`registry.${k}`, data.registry?.[k], fieldLabels[k]));
        if (data.isOfficialOwnerOfDominant === "false") need("dominantClaimTrackingCode", data.dominantClaimTrackingCode, "کد رهگیری ثبت ادعای مالکیت عین یا منافع یا حق انتفاع ملک صاحب حق");
      }
    }
    // درج گواهی اقدام
    if (service === "action-certificates") {
      need("isClaimantDeceased", data.isClaimantDeceased, "آیا مدعی فوت شده است؟");
      need("claimTrackingCode", data.claimTrackingCode, "کد رهگیری درج ادعا");
      if (data.isClaimantDeceased === "true") {
        need("deceasedNationalCode", data.deceasedNationalCode, "کد ملی متوفی"); put("deceasedNationalCode", nationalCodeError(data.deceasedNationalCode, "کد ملی متوفی"));
        need("deathDate", data.deathDate, "تاریخ فوت مدعی");
      }
    }
    // تهیه نقشه ثبتی
    if (service === "maps") {
      need("province", data.province, "استان"); need("county", data.county, "شهرستان"); need("city", data.city, "شهر/روستا");
      need("lat", data.lat, "عرض جغرافیایی"); need("lng", data.lng, "طول جغرافیایی");
      if (data.lat !== "" && data.lat != null && (Number(data.lat) < 24 || Number(data.lat) > 40.5)) e.lat = "عرض جغرافیایی خارج از محدوده ایران است (بین ۲۴ تا ۴۰٫۵)";
      if (data.lng !== "" && data.lng != null && (Number(data.lng) < 43.5 || Number(data.lng) > 64)) e.lng = "طول جغرافیایی خارج از محدوده ایران است (بین ۴۳٫۵ تا ۶۴)";
      need("address", data.address, "نشانی ملک");
      need("propertyType", data.propertyType, "نوع ملک"); need("usage", data.usage, "کاربری ملک"); need("ownershipType", data.ownershipType, "نوع مالکیت");
      need("approximateArea", data.approximateArea, "مساحت تقریبی ملک");
      if (data.approximateArea !== "" && data.approximateArea != null && !(Number(asciiDigits(String(data.approximateArea))) > 0)) e.approximateArea = "مساحت تقریبی ملک باید بیشتر از صفر باشد";
      need("hasBuildings", data.hasBuildings, "آیا ملک اعیانی دارد؟");
      need("annexCount", data.annexCount, "تعداد منضمات");
      if (data.annexCount !== "" && data.annexCount != null) { const n = Number(asciiDigits(String(data.annexCount))); if (!Number.isInteger(n) || n < 0) e.annexCount = "تعداد منضمات باید عدد صحیح ۰ یا بیشتر باشد"; }
      need("grantAccess", data.grantAccess, "آیا متقاضی درخواست اعطای دسترسی اشخاص دیگر به نقشه را دارد؟");
      if (data.grantAccess === "true") {
        const list = String(data.accessList || "").split(/[\s,،]+/).filter(Boolean);
        if (showAll && !list.length) e.accessList = "حداقل یک کد ملی یا شناسه ملی وارد کنید";
        const bad = list.find(x => personIdError(x));
        if (bad) e.accessList = `«${bad}»: ${personIdError(bad)}`;
      }
      need("surveyorNationalCode", data.surveyorNationalCode, "کد ملی کارشناس نقشه برداری"); put("surveyorNationalCode", nationalCodeError(data.surveyorNationalCode, "کد ملی کارشناس نقشه برداری"));
    }
    return e;
  })();
  const er = (key: string) => errs[key];

  // انتخاب‌هایی که طبق سند مانع ادامه است، همان لحظه در پنجره پیام اعلام می‌شوند
  const blockAlert = (title: string, text: string) => alertError(title, [text]);
  const onSana = (v: string) => { setApp("sanaRegistered", v); if (v && !isSanaRegistered(v)) blockAlert("امکان ثبت درخواست وجود ندارد", NOTE.sana); };
  const onNote5 = (v: string) => { set("informedOfNote5", v); if (v === "false") blockAlert("امکان ثبت درخواست وجود ندارد", NOTE.note5); };
  const onBirthDate = (v: any) => { setApp("birthDate", v); if (v && ageInYears(v) < MIN_AGE) blockAlert("امکان ثبت درخواست وجود ندارد", `${NOTE.nationalCode} (سن متقاضی طبق تاریخ تولد وارد شده ${new Intl.NumberFormat("fa-IR").format(Math.max(0, ageInYears(v)))} سال است)`); };

  const uploadDoc = async () => {
    if (!file) return existingDocFile;
    const fd = new FormData(); fd.append("file", file); fd.append("kind", "representation_doc");
    const d = await api<any>("/api/files", { method: "POST", body: fd });
    return d.file?.id;
  };

  const buildPayload = async () => {
    const applicant = clean({
      nationalCode: asciiDigits(app.nationalCode || ""),
      ...(service === "claims" ? { birthDate: toGregorianDate(app.birthDate) } : {}),
      mobile: asciiDigits(app.mobile || ""),
      sanaRegistered: app.sanaRegistered || undefined,
      role: app.role || undefined,
    });
    let representation: any;
    if (isLegal || isNatural) {
      const document = needsDoc ? clean({
        fileId: await uploadDoc(),
        date: toGregorianDate(rep.document?.date),
        officialDocId: rep.document?.officialDocId?.trim() || undefined,
        verificationCode: rep.document?.verificationCode?.trim() || undefined,
      }) : undefined;
      representation = isLegal
        ? clean({ legalNationalId: asciiDigits(rep.legalNationalId || ""), ...(service === "claims" ? { establishmentDate: toGregorianDate(rep.establishmentDate) } : {}), verificationMethod: rep.verificationMethod || undefined, document })
        : clean({ principalNationalCode: asciiDigits(rep.principalNationalCode || ""), ...(service === "claims" ? { principalBirthDate: toGregorianDate(rep.principalBirthDate) } : {}), document });
    }
    const common = { applicant, ...(representation ? { representation } : {}), ...(needsExpert && data.expertNationalCode ? { expertNationalCode: asciiDigits(data.expertNationalCode) } : {}) };
    const bool = (v: any) => (v === "true" ? true : v === "false" ? false : undefined);
    if (service === "maps") return {
      ...common, province: data.province, county: data.county, city: data.city,
      location: { lat: Number(data.lat), lng: Number(data.lng) }, address: data.address,
      postalCode: asciiDigits(data.postalCode || "") || undefined,
      propertyType: data.propertyType || undefined, approximateArea: data.approximateArea === "" ? undefined : Number(asciiDigits(String(data.approximateArea))),
      usage: data.usage || undefined, ownershipType: data.ownershipType || undefined, hasBuildings: bool(data.hasBuildings),
      annexCount: data.annexCount === "" ? undefined : Number(asciiDigits(String(data.annexCount))), grantAccess: bool(data.grantAccess),
      accessList: data.grantAccess === "true" ? String(data.accessList || "").split(/[\s,،]+/).filter(Boolean).map(asciiDigits) : [],
      surveyorNationalCode: asciiDigits(data.surveyorNationalCode || ""),
    };
    if (service === "claims") return {
      ...common, postalCode: asciiDigits(data.postalCode || ""), informedOfNote5: bool(data.informedOfNote5),
      mapTrackingCode: data.mapTrackingCode?.trim(), claimType: data.claimType || undefined,
      ...(data.claimType === "easement" ? { easement: { isOfficialOwnerOfDominant: bool(data.isOfficialOwnerOfDominant), ...(data.isOfficialOwnerOfDominant === "true" ? { registry: data.registry || {} } : { dominantClaimTrackingCode: data.dominantClaimTrackingCode?.trim() }) } } : {}),
    };
    const deceased = data.isClaimantDeceased === "true";
    return { ...common, isClaimantDeceased: bool(data.isClaimantDeceased), claimTrackingCode: data.claimTrackingCode?.trim(), ...(deceased ? { deceased: { nationalCode: asciiDigits(data.deceasedNationalCode || ""), deathDate: toGregorianDate(data.deathDate) } } : {}) };
  };

  const save = async (sendNow: boolean) => {
    setError(""); setApiErrors([]); setShowAll(true);
    const problems = collectProblems();
    if (problems.length) { await alertError("اطلاعات فرم کامل یا صحیح نیست؛ موارد زیر را اصلاح کنید", problems); return; }
    if (sendNow && base.requirePayment && fee > 0 && !paid && !(record && Number(record.dueAmount) === 0)) {
      await alertError("پیش از ارسال به سازمان، دریافت هزینه از متقاضی را تأیید کنید (ماده ۱۱).");
      return;
    }
    setBusy(true);
    try {
      const payload: any = await buildPayload();
      if (sendNow) payload.payment = { confirmed: paid, reference: payRef.trim() || undefined };
      const qs = sendNow ? "?submit=1" : "";
      const init = json(record ? "PUT" : "POST", payload);
      if (!record) init.headers = { "Idempotency-Key": idemKey };
      const d = await api<any>(record ? `/api/${service}/${record.id}${qs}` : `/api/${service}${qs}`, init);
      if (!sendNow) {
        alertSuccess(d.duplicate ? "این درخواست قبلاً ثبت شده بود؛ درخواست تکراری ساخته نشد" : (d.message || "پیش‌نویس ذخیره شد"));
      } else {
        const ui = OUTCOME_UI[d.outcome] || { icon: "info" as const, title: "درخواست ثبت شد" };
        const details = (d.orgErrors || []).map((x: any) => { const f = fieldLabel(x.field || ""); const m = faText(x.message || ""); return f ? `${f}: ${m}` : m; });
        await alertOutcome({
          icon: ui.icon, title: ui.title, text: faText(d.message || ""), details,
          simulation: (d.simulationMissing || []).map((r: any) => `${r.value} — ${r.title}`),
          extra: [d.request?.requestNumber ? `شماره درخواست: ${d.request.requestNumber}` : "", d.devOtp ? `رمز یکبارمصرف (فقط محیط آزمایشی): ${d.devOtp}` : "", d.duplicate ? "این فرم قبلاً ثبت شده بود؛ درخواست تکراری ساخته نشد." : ""].filter(Boolean).join(" · "),
        });
      }
      onSaved(d.request);
    } catch (e: any) {
      const m = msgOf(e); const f = errorFields(e);
      setError(m); setApiErrors(f); alertError(m, f);
    } finally { setBusy(false); }
  };

  /** همه خطاها با فرض «تلاش ثبت» (فیلدهای خالی هم) — برای پنجره پیام پیش از ارسال */
  function collectProblems(): string[] {
    const keys = Object.keys(errs);
    // errs با showAll قبلی ساخته شده؛ برای اولین تلاش، فیلدهای خالی را هم دستی بررسی می‌کنیم
    const required = Array.from(document.querySelectorAll<HTMLInputElement | HTMLSelectElement>(".form-modal [required]"))
      .filter(el => !String(el.value ?? "").trim())
      .map(el => (el.closest(".form-field")?.querySelector(".field-caption")?.textContent || "").replace(/\s*\*\s*$/, "").trim())
      .filter(Boolean)
      .map(l => `${l}: این فیلد الزامی است`);
    // خطاهای «الزامی» از روی خود فرم جمع می‌شوند (بالا)؛ اینجا فقط خطاهای قالب و ملاحظات
    const msgs = keys.filter(k => !/الزامی است$/.test(errs[k])).map(k => `${fieldLabel(k)}: ${errs[k]}`);
    return Array.from(new Set([...msgs, ...required]));
  }

  const applicantGroup = <RequestSection title="اطلاعات اولیه متقاضی" number="۱" tone="blue">
    <Input label="کد ملی متقاضی" required hint={NOTE.nationalCode} value={app.nationalCode || ""} onChange={v => setApp("nationalCode", v)} maxLength={10} inputMode="numeric" error={er("applicant.nationalCode")} />
    {service === "claims" && <DateInput label="تاریخ تولد متقاضی" required pastOnly startYearsAgo={30} value={app.birthDate} onChange={onBirthDate} error={er("applicant.birthDate")} />}
    <Input label="شماره تلفن همراه متقاضی" required hint={NOTE.mobile} value={app.mobile || ""} onChange={v => setApp("mobile", v)} maxLength={11} inputMode="numeric" error={er("applicant.mobile")} />
    <SelectInput label="وضعیت ثبت نام متقاضی در سامانه ثنا قوه قضاییه" required hint={NOTE.sana} value={app.sanaRegistered ?? ""} onChange={onSana} options={opts("sanaStatuses")} error={er("applicant.sanaRegistered")} />
    <SelectInput label="سمت متقاضی" required value={app.role || ""} onChange={v => setApp("role", v)} options={opts("applicantRoles").map((o: any) => (service === "action-certificates" && o.value === "principal" ? { ...o, label: `${o.label}¹` } : o))} hint={service === "action-certificates" ? NOTE.principalFoot : undefined} error={er("applicant.role")} />
    {service === "claims" && <Input label="کد پستی متقاضی" required hint={NOTE.postal} value={data.postalCode || ""} onChange={v => set("postalCode", v)} maxLength={10} inputMode="numeric" error={er("postalCode")} />}
  </RequestSection>;

  const docFields = (official: boolean) => <>
    <FileInput label={official ? "تصویر سند رسمی نمایندگی" : "تصویر سند نمایندگی"} required={!existingDocFile} onChange={setFile} hint={existingDocFile ? "سند قبلی ثبت شده است؛ فقط برای جایگزینی، فایل جدید انتخاب کنید." : undefined} />
    <DateInput label="تاریخ تنظیم سند نمایندگی" required pastOnly value={rep.document?.date || ""} onChange={v => setDoc({ date: v })} error={er("representation.document.date")} />
    <Input label="شناسه سند رسمی نمایندگی" value={rep.document?.officialDocId || ""} onChange={v => setDoc({ officialDocId: v })} />
    <Input label="رمز تصدیق" value={rep.document?.verificationCode || ""} onChange={v => setDoc({ verificationCode: v })} />
  </>;

  const representationGroups = <>
    {isLegal && <DocGroup intro={ART.art8} tone="violet">
      <Input label="شناسه ملی شخص حقوقی" required value={rep.legalNationalId || ""} onChange={v => setRep({ legalNationalId: v })} maxLength={11} inputMode="numeric" error={er("representation.legalNationalId")} />
      {service === "claims" && <DateInput label="تاریخ تأسیس شخص حقوقی" required pastOnly value={rep.establishmentDate} onChange={v => setRep({ establishmentDate: v })} error={er("representation.establishmentDate")} />}
      <SelectInput label="نحوه احراز نمایندگی" required hint={NOTE.legalDb} value={rep.verificationMethod || ""} onChange={v => setRep({ verificationMethod: v })} options={opts("representationVerificationMethods")} error={er("representation.verificationMethod")} />
    </DocGroup>}
    {isLegal && rep.verificationMethod === "document_upload" && <DocGroup intro={ART.art9} tone="violet">{docFields(false)}</DocGroup>}
    {isNatural && <DocGroup intro={ART.art10} tone="violet">
      <Input label="کد ملی اصیل" required hint={service === "action-certificates" ? undefined : NOTE.principalAlive} value={rep.principalNationalCode || ""} onChange={v => setRep({ principalNationalCode: v })} maxLength={10} inputMode="numeric" error={er("representation.principalNationalCode")} />
      {service === "claims" && <DateInput label="تاریخ تولد اصیل" required pastOnly startYearsAgo={30} value={rep.principalBirthDate} onChange={v => setRep({ principalBirthDate: v })} error={er("representation.principalBirthDate")} />}
      {docFields(true)}
    </DocGroup>}
  </>;
  // ماده ۱۲ (بعد از ماده ۱۱ هزینه، مطابق ترتیب سند)
  const expertGroup = needsExpert && <DocGroup intro={ART.art12} tone="teal">
    <Input label="کد ملی کارشناس امور ثبتی و حقوقی" required hint={NOTE.expert} value={data.expertNationalCode || ""} onChange={v => set("expertNationalCode", v)} maxLength={10} inputMode="numeric" error={er("expertNationalCode")} />
  </DocGroup>;

  const mapGroups = service === "maps" && <>
    <RequestSection title="اطلاعات مکانی ملک" number="۲" tone="green">
      <Input label="استان" required value={data.province || ""} onChange={v => set("province", v)} error={er("province")} />
      <Input label="شهرستان" required value={data.county || ""} onChange={v => set("county", v)} error={er("county")} />
      <Input label="شهر/روستا" required value={data.city || ""} onChange={v => set("city", v)} error={er("city")} />
      <CoordinateMapPicker lat={data.lat} lng={data.lng} onChange={(lat, lng) => setData(d => ({ ...d, lat: String(lat), lng: String(lng) }))} />
      <div className="coordinate-mode wide" role="group" aria-label="نحوه تعیین مختصات"><button type="button" className={coordinateMode === "map" ? "selected" : ""} onClick={() => setCoordinateMode("map")}>انتخاب روی نقشه</button><button type="button" className={coordinateMode === "manual" ? "selected" : ""} onClick={() => setCoordinateMode("manual")}>ورود دستی</button></div>
      <Input label="عرض جغرافیایی" required type="number" step="any" readOnly={coordinateMode === "map"} value={data.lat ?? ""} onChange={v => set("lat", v)} hint="بین ۲۴ تا ۴۰٫۵" error={er("lat")} />
      <Input label="طول جغرافیایی" required type="number" step="any" readOnly={coordinateMode === "map"} value={data.lng ?? ""} onChange={v => set("lng", v)} hint="بین ۴۳٫۵ تا ۶۴" error={er("lng")} />
      <Input label="نشانی ملک" required value={data.address || ""} onChange={v => set("address", v)} wide error={er("address")} />
      <Input label="کدپستی" value={data.postalCode || ""} onChange={v => set("postalCode", v)} maxLength={10} inputMode="numeric" error={er("postalCode")} />
    </RequestSection>
    <RequestSection title="اطلاعات ملک" number="۳" tone="amber">
      <SelectInput label="نوع ملک" required value={data.propertyType || ""} onChange={v => set("propertyType", v)} options={opts("propertyTypes")} error={er("propertyType")} />
      <Input label="مساحت تقریبی ملک" required type="number" value={data.approximateArea ?? ""} onChange={v => set("approximateArea", v)} error={er("approximateArea")} />
      <SelectInput label="کاربری ملک" required value={data.usage || ""} onChange={v => set("usage", v)} options={opts("propertyUsages")} error={er("usage")} />
      <SelectInput label="نوع مالکیت" required value={data.ownershipType || ""} onChange={v => set("ownershipType", v)} options={opts("ownershipTypes")} error={er("ownershipType")} />
      <SelectInput label="آیا ملک اعیانی دارد؟" required value={data.hasBuildings ?? ""} onChange={v => set("hasBuildings", v)} options={YES_NO} error={er("hasBuildings")} />
      <Input label="تعداد منضمات (از قبیل پارکینگ و انباری)" required type="number" value={data.annexCount ?? ""} onChange={v => set("annexCount", v)} hint="عددی از ۰ تا ..." error={er("annexCount")} />
    </RequestSection>
    <RequestSection title="درخواست اعطای دسترسی اشخاص دیگر به نقشه" number="۴" tone="violet">
      <SelectInput label="آیا متقاضی درخواست اعطای دسترسی اشخاص دیگر به نقشه را دارد؟" required value={data.grantAccess ?? ""} onChange={v => set("grantAccess", v)} options={YES_NO} error={er("grantAccess")} />
    </RequestSection>
    {data.grantAccess === "true" && <DocGroup intro={ART.map7} tone="violet">
      <Input label="لیست کد ملی و یا شناسه ملی اشخاصی که قرار است به نقشه دسترسی داشته باشد" required wide value={data.accessList || ""} onChange={v => set("accessList", v)} error={er("accessList")} hint="برای اشخاص حقیقی کد ملی و برای اشخاص حقوقی شناسه ملی (چند مورد را با ویرگول جدا کنید)" />
    </DocGroup>}
  </>;

  const alreadyPaid = record && Number(record.paidAmount) > 0 && Number(record.dueAmount) === 0;
  // گروه‌ها مطابق جدول ماده ۶ سند درج ادعا: ۲) اطلاع متقاضی از مفاد تبصره ۵ ماده ۱۰ قانون، ۳) نقشه، ۴) اطلاعات کلی ادعا
  const claimGroups = service === "claims" && <>
  <RequestSection title="اطلاع متقاضی از مفاد تبصره ۵ ماده ۱۰ قانون" number="۲" tone="amber">
    <SelectInput label="اعلام اطلاع متقاضی از مفاد تبصره ۵ ماده ۱۰ قانون" required hint={NOTE.note5} value={data.informedOfNote5 ?? ""} onChange={onNote5} error={er("informedOfNote5")} options={[{ value: "true", label: "مطلع هستم" }, { value: "false", label: "مطلع نیستم" }]} />
  </RequestSection>
  <RequestSection title="نقشه" number="۳" tone="green" foot={NOTE.mapCodeFoot}>
    <Input label="کد رهگیری نقشه¹" required hint={NOTE.mapCode} value={data.mapTrackingCode || ""} onChange={v => set("mapTrackingCode", v)} error={er("mapTrackingCode")} />
  </RequestSection>
  <RequestSection title="اطلاعات کلی ادعا" number="۴" tone="violet">
    <section className="claim-subsection wide">
      <SelectInput label="نوع ادعا" required value={data.claimType || ""} onChange={v => set("claimType", v)} options={opts("claimTypes")} error={er("claimType")} />
      {data.claimType === "easement" && <div className="claim-conditional-block wide"><p className="doc-article">{ART.claim7}</p><div className="form-grid">
        <SelectInput label="آیا مدعی مالک رسمی ملک صاحب حق ارتفاق است؟" required value={data.isOfficialOwnerOfDominant ?? ""} onChange={v => set("isOfficialOwnerOfDominant", v)} options={YES_NO} />
      </div></div>}
      {data.claimType === "easement" && data.isOfficialOwnerOfDominant === "true" && <div className="claim-conditional-block wide"><p className="doc-article">{ART.claim7n1}</p><div className="form-grid">
        <Input label="واحد ثبتی" required value={data.registry?.unit || ""} onChange={v => setReg("unit", v)} />
        <Input label="بخش ثبتی" required value={data.registry?.section || ""} onChange={v => setReg("section", v)} />
        <Input label="ناحیه ثبتی" required value={data.registry?.district || ""} onChange={v => setReg("district", v)} />
        <Input label="پلاک اصلی ثبتی" required value={data.registry?.mainPlate || ""} onChange={v => setReg("mainPlate", v)} />
        <Input label="پلاک فرعی ثبتی" required value={data.registry?.subPlate || ""} onChange={v => setReg("subPlate", v)} />
        <Input label="مفروز از" required hint={NOTE.separatedFrom} value={data.registry?.separatedFrom || ""} onChange={v => setReg("separatedFrom", v)} />
      </div></div>}
      {data.claimType === "easement" && data.isOfficialOwnerOfDominant === "false" && <div className="claim-conditional-block wide"><p className="doc-article">{ART.claim7n2}</p><div className="form-grid">
        <Input label="کد رهگیری ثبت ادعای مالکیت عین یا منافع یا حق انتفاع ملک صاحب حق" required wide hint={NOTE.dominantCode} value={data.dominantClaimTrackingCode || ""} onChange={v => set("dominantClaimTrackingCode", v)} />
      </div></div>}
    </section>
  </RequestSection>
  </>;

  const certGroups = service === "action-certificates" && <>
    <DocGroup title="اطلاعات ادعا" tone="green">
      <SelectInput label="آیا مدعی فوت شده است؟" required value={data.isClaimantDeceased ?? ""} onChange={v => set("isClaimantDeceased", v)} options={BALI_NO} error={er("isClaimantDeceased")} />
      <Input label="کد رهگیری درج ادعا" required wide hint={`${NOTE.claimCode1}\n${NOTE.claimCode2}`} value={data.claimTrackingCode || ""} onChange={v => set("claimTrackingCode", v)} error={er("claimTrackingCode")} />
    </DocGroup>
    {data.isClaimantDeceased === "true" && <DocGroup intro={ART.cert7} tone="amber">
      <Input label="کد ملی متوفی" required hint={NOTE.heir} value={data.deceasedNationalCode || ""} onChange={v => set("deceasedNationalCode", v)} maxLength={10} inputMode="numeric" error={er("deceasedNationalCode")} />
      <DateInput label="تاریخ فوت مدعی" required pastOnly hint={NOTE.deathDate} value={data.deathDate} onChange={v => set("deathDate", v)} error={er("deathDate")} />
    </DocGroup>}
  </>;

  const surveyorGroup = service === "maps" && <DocGroup title="تخصیص کارشناس نقشه‌بردار" intro={ART.map13} tone="teal">
    <Input label="کد ملی کارشناس نقشه برداری" required hint={NOTE.surveyor} value={data.surveyorNationalCode || ""} onChange={v => set("surveyorNationalCode", v)} maxLength={10} inputMode="numeric" error={er("surveyorNationalCode")} />
  </DocGroup>;

  const tariff = base.tariff || {};
  const feeGroup = <DocGroup intro={T.art11} tone="gray" foot={T.note11}>
    <dl className="fee-table wide">
      <div><dt>{FEE_LABEL[service]}</dt><dd>{money(tariff.amount)}</dd></div>
      {needsExpert && <div><dt>هزینه بررسی اسناد نمایندگی توسط کارشناس</dt><dd>{money(tariff.expertReviewFee)}</dd></div>}
    </dl>
    {alreadyPaid ? <p className="field-note wide">هزینه این درخواست قبلاً دریافت شده است.</p> : base.requirePayment && fee > 0 ? <>
      <label className="check-line wide"><input type="checkbox" checked={paid} onChange={e => setPaid(e.target.checked)} /> {service === "maps" ? "هزینه از متقاضی به صورت علی‌الحساب دریافت شد" : `${FEE_LABEL[service].replace(" توسط کارگزاری", "")} از متقاضی دریافت شد`}</label>
      {paid && <Input label="شناسه پرداخت / شماره رسید (اختیاری)" value={payRef} onChange={setPayRef} />}
    </> : null}
  </DocGroup>;

  return <ModalShell title={`${record ? "ویرایش" : "ثبت"} — ${meta.title}`} onClose={onClose} wide>
    <form noValidate onSubmit={e => { e.preventDefault(); save(true); }}>
      <div className="doc-stage"><h3>{T.stage1}</h3><p>{T.art6}</p></div>
      {(error || apiErrors.length > 0) && <ErrorBox text={[error, ...apiErrors].filter(Boolean).join(" · ")} />}
      {applicantGroup}
      {claimGroups}
      {certGroups}
      {mapGroups}
      {representationGroups}
      {feeGroup}
      {expertGroup}
      {surveyorGroup}
      <div className="form-actions request-form-actions">
        <button type="button" className="secondary" onClick={onClose} disabled={busy}>انصراف</button>
        <button type="button" className="secondary" disabled={busy} onClick={() => save(false)}>ذخیره پیش‌نویس</button>
        <button className="primary" disabled={busy}>{busy ? "در حال ارسال به سازمان…" : "ثبت و ارسال به سازمان"}</button>
        {/* <p className="field-note send-note">با «ثبت و ارسال به سازمان»، درخواست ثبت می‌شود و همان لحظه پاسخ سازمان (تأیید یا علت بازگشت) نمایش داده می‌شود. کلیک دوباره، درخواست تکراری نمی‌سازد.</p> */}
      </div>
    </form>
  </ModalShell>;
}

// ================= اطلاعات پایه (سه سند الزامات) =================
function BaseInfoWorkspace({ refreshKey, canWrite, category }: { refreshKey: number; canWrite: boolean; category: string; onCategory?: (key: string) => void }) {
  const [cats, setCats] = useState<any[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(""); const [tick, setTick] = useState(0);
  const active = category; const [newLabel, setNewLabel] = useState(""); // دسته از زیرمنوی «اطلاعات پایه» در منوی کناری انتخاب می‌شود
  useEffect(() => { let live = true; setLoading(true); api<any>("/api/base-info").then(d => { if (!live) return; setCats(d.categories || []); setError(""); }).catch(e => live && setError(msgOf(e))).finally(() => live && setLoading(false)); return () => { live = false; }; }, [refreshKey, tick]);
  const cat = cats.find(c => c.key === active) || cats[0];
  const isSana = cat?.key === "sanaStatuses";
  const activeItems = (cat?.items || []).filter((i: any) => i.isActive);
  const removedItems = (cat?.items || []).filter((i: any) => !i.isActive && i.isDefault);
  const run = async (fn: () => Promise<any>) => { try { const d = await fn(); alertSuccess(faText(d?.message || "انجام شد")); setTick(x => x + 1); return true; } catch (e: any) { alertError(msgOf(e), errorFields(e)); return false; } };
  const rename = async (item: any) => {
    const { value } = await Swal.fire({ title: "ویرایش عنوان گزینه", input: "text", inputValue: item.label, showCancelButton: true, confirmButtonText: "ذخیره", cancelButtonText: "انصراف", customClass: { popup: "swal-rtl" }, inputValidator: v => (!v.trim() ? "عنوان نمی‌تواند خالی باشد" : undefined) });
    if (value) run(() => api(`/api/base-info/items/${item.id}`, json("PUT", { label: value.trim() })));
  };
  const restore = (item: any) => run(() => api(`/api/base-info/items/${item.id}`, json("PUT", { isActive: true })));
  const remove = async (item: any) => { if (await confirmAction(`گزینه «${item.label}» از فهرست «${cat.title}» حذف شود؟`, "بله، حذف شود")) run(() => api(`/api/base-info/items/${item.id}`, json("DELETE"))); };
  const add = async (e: FormEvent) => { e.preventDefault(); if (!newLabel.trim() || !cat) return; if (await run(() => api("/api/base-info/items", json("POST", { category: cat.key, label: newLabel.trim() })))) setNewLabel(""); };
  const columns: ResponsiveTableColumn<any>[] = [
    { label: "عنوان گزینه", render: i => <b>{i.label}</b> },
    ...(isSana ? [{ label: "معنا برای سازمان", render: (i: any) => <span className={`status ${i.registered ? "green" : "rose"}`}><i />{i.registered ? "ثبت نام کرده" : "ثبت نام نکرده"}</span> }] : []),
    { label: "منبع", render: i => i.isDefault ? "پیش‌فرض سند" : "افزوده مدیر" },
    { label: "عملیات", render: i => canWrite ? <div className="row-actions"><button className="icon-btn" title="ویرایش عنوان" onClick={() => rename(i)}><Pencil size={16} /></button><button className="icon-btn danger-icon" title="حذف" onClick={() => remove(i)}><Trash2 size={16} /></button></div> : "—" },
  ];
  return <><section className="welcome"><div><div className="eyebrow"><span /> اسناد الزامات</div><h1>اطلاعات پایه</h1><p>اطلاعات پایه: لیستی از گزینه‌ها که باید کارگزاری از سازمان به عنوان مقادیر ممکن به عنوان یک قلم اطلاعاتی دریافت نماید. گزینه‌های همه فرم‌ها از همین‌جا خوانده می‌شود؛ مقادیر پیش‌فرض طبق اسناد الزامات است.</p></div></section>
    {error ? <ErrorBox text={error} /> : loading && !cats.length ? <Loading /> : <section className="records baseinfo">
      <div className="baseinfo-layout single">
        {cat && <div className="baseinfo-items">
          <div className="records-head"><div><h2>{cat.title}</h2><p>{(cat.refs || []).join("، ")}</p></div></div>
          {isSana && <p className="field-note">سازمان فقط گزینه‌هایی با معنای «ثبت نام کرده» را می‌پذیرد (گزینه جدیدی که اضافه شود به معنای «ثبت نام نکرده» است)؛ با انتخاب گزینه «ثبت نام نکرده» در فرم، درخواست با علت «متقاضی باید در سامانه ثنا ثبت نام کرده باشد.» بازگشت داده می‌شود.</p>}
          {/* افزودن: هر گزینه اطلاعات پایه یک فیلد (عنوان) دارد، پس ورودی بالای جدول است */}
          {canWrite && <form className="baseinfo-add baseinfo-add-top" onSubmit={add}>
            <input value={newLabel} onChange={e => setNewLabel(e.target.value)} placeholder={`گزینه جدید برای «${cat.title}»`} maxLength={200} aria-label={`گزینه جدید برای «${cat.title}»`} />
            <button className="primary" disabled={!newLabel.trim()}><Plus size={16} /> افزودن</button>
          </form>}
          <ResponsiveTable rows={activeItems} rowKey={(i: any) => i.id} emptyText="گزینه‌ای ثبت نشده است." columns={columns} />
          {canWrite && removedItems.length > 0 && <div className="baseinfo-removed"><b>حذف‌شده‌ها (پیش‌فرض سند)</b>{removedItems.map((i: any) => <span key={i.id} className="sim-chip">{i.label}<button title="بازگردانی" onClick={() => restore(i)}><RefreshCw size={13} /></button></span>)}</div>}
          {!canWrite && <p className="muted">فقط مدیر سامانه می‌تواند گزینه‌ها را اضافه، ویرایش یا حذف کند.</p>}
        </div>}
      </div>
    </section>}</>;
}
// ================= شبیه‌ساز سازمان ثبت =================
function SimulatorWorkspace({ refreshKey, canWrite: canEdit }: { refreshKey: number; canWrite: boolean }) {
  const [data, setData] = useState<any>(null); const [error, setError] = useState(""); const [tick, setTick] = useState(0);
  const [mode, setMode] = useState<"single" | "multi">("single");
  const [kind, setKind] = useState(""); const [value, setValue] = useState(""); const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false); const [touched, setTouched] = useState(false);
  useEffect(() => { let live = true; api<any>("/api/simulator").then(d => live && (setData(d), setError(""))).catch(e => live && setError(msgOf(e))); return () => { live = false; }; }, [refreshKey, tick]);
  const kinds: any[] = data?.kinds || [];
  const def = kinds.find(k => k.kind === kind);
  const fa = (n: number) => new Intl.NumberFormat("fa-IR").format(n);
  // اعتبارسنجی همان لحظه، متناسب با نوع مقدار سناریو
  const errorFor = (k: any, v: string) => !k || !v.trim() ? "" : k.valueType === "mobile" ? mobileError(v) : k.valueType === "postalCode" ? postalCodeError(v) : k.valueType === "personId" ? personIdError(v) : nationalCodeError(v);
  const singleError = errorFor(def, value);
  // حالت چند سناریو: سناریوهایی که قالب مقدار با آن‌ها نمی‌خواند غیرفعال می‌شوند
  const fits = (k: any) => !value.trim() || !errorFor(k, value);
  const multiKinds = picked.filter(k => fits(kinds.find(x => x.kind === k)));
  const multiError = mode === "multi" && value.trim() && !kinds.some(k => fits(k)) ? "این مقدار با قالب هیچ سناریویی (کد ملی، شماره همراه، کد پستی) سازگار نیست" : "";
  const togglePick = (k: string) => setPicked(p => p.includes(k) ? p.filter(x => x !== k) : [...p, k]);
  const add = async (e: FormEvent) => {
    e.preventDefault(); setTouched(true);
    const v = asciiDigits(value.trim());
    if (mode === "single") {
      if (!def) { alertError("سناریو را انتخاب کنید"); return; }
      if (!v) { alertError(`${def.input} را وارد کنید`); return; }
      if (singleError) { alertError(singleError); return; }
    } else {
      if (!v) { alertError("مقدار را وارد کنید"); return; }
      if (multiError) { alertError(multiError); return; }
      if (!multiKinds.length) { alertError("حداقل یک سناریو را تیک بزنید"); return; }
    }
    setBusy(true);
    try {
      const d = mode === "single" ? await api<any>("/api/simulator/rules", json("POST", { kind, value: v })) : await api<any>("/api/simulator/rules/bulk", json("POST", { value: v, kinds: multiKinds }));
      alertSuccess(d.message); setValue(""); setTouched(false); setTick(x => x + 1);
    } catch (err: any) { alertError(msgOf(err), errorFields(err).filter((m: string) => !m.endsWith(msgOf(err)))); } finally { setBusy(false); }
  };
  const remove = async (r: any) => {
    if (!await confirmAction(`«${r.value}» از سناریوی «${r.title}» حذف شود؟ پس از حذف، پاسخ سازمان برای آن منفی است.`, "بله، حذف شود")) return;
    try { const d = await api<any>(`/api/simulator/rules/${r.id}`, json("DELETE")); alertSuccess(d.message); setTick(x => x + 1); } catch (e: any) { alertError(msgOf(e), errorFields(e)); }
  };
  const rows = kinds.flatMap((k: any) => [
    ...k.envValues.map((v: string) => ({ key: `env-${k.kind}-${v}`, value: v, title: k.title, env: true })),
    ...k.rules.map((r: any) => ({ key: `r-${r.id}`, id: r.id, value: r.value, title: k.title, createdAt: r.createdAt })),
  ]);
  const columns: ResponsiveTableColumn<any>[] = [
    { label: "مقدار", render: r => <b dir="ltr">{r.value}</b> },
    { label: "ثبت‌شده در سازمان (پاسخ مثبت)", render: r => <span className="sim-positive">{r.title}</span> },
    { label: "تاریخ ثبت", render: r => r.env ? "تنظیمات سرور" : dateLabel(r.createdAt) },
    { label: "عملیات", render: r => r.env || !canEdit ? "—" : <button className="icon-btn danger-icon" title="حذف" onClick={() => remove(r)}><Trash2 size={16} /></button> },
  ];
  return <><section className="welcome"><div><div className="eyebrow"><span /> محیط آزمایشی</div><h1>شبیه‌ساز سازمان ثبت</h1><p>شبیه‌ساز نقش پایگاه‌های اطلاعاتی سازمان را دارد. هر کد ملی، شماره همراه یا کد پستی که اینجا ثبت شود، پاسخ استعلام سازمان برای آن <b>مثبت</b> است. مقداری که ثبت نشده باشد، پاسخ <b>منفی</b> می‌گیرد و درخواست با پیام سند بازگشت داده می‌شود.</p></div></section>
    {error ? <ErrorBox text={error} /> : !data ? <Loading /> : <section className="records sim-simple">
      {data.mode !== "mock" && <ErrorBox text="درگاه سازمان در حالت واقعی است؛ شبیه‌ساز غیرفعال است." />}
      {canEdit && data.mode === "mock" && <form className="sim-add" onSubmit={add} noValidate>
        <div className="sim-mode wide" role="tablist" aria-label="نحوه ثبت">
          <button type="button" role="tab" aria-selected={mode === "single"} className={mode === "single" ? "selected" : ""} onClick={() => setMode("single")}>ثبت در یک سناریو</button>
          <button type="button" role="tab" aria-selected={mode === "multi"} className={mode === "multi" ? "selected" : ""} onClick={() => setMode("multi")}>ثبت یک مقدار در چند سناریو</button>
        </div>
        {mode === "single" ? <>
          <SelectInput label="سناریو" required value={kind} onChange={v => setKind(v)} options={kinds.map(k => ({ value: k.kind, label: k.title }))} hint={def ? `اگر ثبت نشود، پاسخ سازمان: «${def.effect}»` : undefined} />
          <Input label={def ? def.input : "مقدار"} required value={value} onChange={v => { setValue(v); setTouched(true); }} maxLength={11} inputMode="numeric" placeholder={def ? def.input : "ابتدا سناریو را انتخاب کنید"} error={touched ? singleError : ""} />
        </> : <>
          <Input label="کد ملی / شماره تلفن همراه / کد پستی" required wide value={value} onChange={v => { setValue(v); setTouched(true); }} maxLength={11} inputMode="numeric" error={touched ? multiError : ""} hint="سپس سناریوهایی را که این مقدار باید در آن‌ها ثبت شود تیک بزنید." />
          <div className="sim-kind-list wide">
            <div className="sim-kind-tools"><b>سناریوها</b><button type="button" className="secondary compact" onClick={() => setPicked(kinds.filter(k => fits(k)).map(k => k.kind))}>انتخاب همه موارد سازگار</button><button type="button" className="secondary compact" onClick={() => setPicked([])}>هیچ‌کدام</button></div>
            {kinds.map(k => { const ok = fits(k); return <label key={k.kind} className={`check-line ${ok ? "" : "disabled"}`} title={ok ? "" : errorFor(k, value)}><input type="checkbox" disabled={!ok} checked={ok && picked.includes(k.kind)} onChange={() => togglePick(k.kind)} /> {k.title}{!ok && <small> — {k.input}</small>}</label>; })}
          </div>
        </>}
        <div className="sim-add-actions wide"><button className="primary" disabled={busy || !value.trim() || (mode === "single" ? (!kind || Boolean(singleError)) : (!multiKinds.length || Boolean(multiError)))}><Plus size={16} /> {busy ? "در حال ثبت…" : mode === "multi" && multiKinds.length ? `ثبت در ${fa(multiKinds.length)} سناریو` : "افزودن"}</button></div>
      </form>}
      <div className="records-head"><div><h2>مقادیر ثبت‌شده</h2><p>{rows.length ? `${fa(rows.length)} مورد — پاسخ سازمان برای این مقادیر مثبت است` : "هنوز مقداری ثبت نشده است؛ پاسخ همه استعلام‌ها منفی است."}</p></div></div>
      {rows.length > 0 && <ResponsiveTable rows={rows} rowKey={(r: any) => r.key} columns={columns} />}
      <p className="field-note sim-map-hint">کد رهگیری نقشه و کد رهگیری ادعا در حالت آزمایشی: هر کدی وارد شود معتبر و متعلق به مدعی همان درخواست در نظر گرفته می‌شود.</p>
    </section>}</>;
}

// ================= مستندات داخل سامانه =================
function DocsWorkspace(_props: { refreshKey: number }) {
  const [key, setKey] = useState("guide"); const [doc, setDoc] = useState<any>(null); const [error, setError] = useState("");
  useEffect(() => { let live = true; setDoc(null); api<any>(`/api/docs/${key}`).then(d => live && (setDoc(d), setError(""))).catch(e => live && setError(msgOf(e))); return () => { live = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return <><section className="welcome"><div><div className="eyebrow"><span /> مستندات</div><h1>راهنما و مستندات سامانه</h1></div><div className="doc-tabs"><button className={key === "guide" ? "primary" : "secondary"} onClick={() => setKey("guide")}>راهنمای سامانه</button><button className={key === "api" ? "primary" : "secondary"} onClick={() => setKey("api")}>مستندات API</button></div></section>
    <section className="records">{error ? <ErrorBox text={error} /> : !doc ? <Loading /> : <article className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.content}</ReactMarkdown></article>}</section></>;
}

const BASE_INFO_ROLES = ["admin","operator","legal_expert"];
const IRAN = { minLat:24, maxLat:40.5, minLng:43.5, maxLng:64 };
const inIran = (lat:number,lng:number) => lat>=IRAN.minLat&&lat<=IRAN.maxLat&&lng>=IRAN.minLng&&lng<=IRAN.maxLng;

const pinIcon = L.divIcon({ className:"leaflet-pin", html:`<svg width="34" height="34" viewBox="0 0 24 24" fill="#d64545" stroke="#fff" stroke-width="1.6"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6" fill="#fff"/></svg>`, iconSize:[34,34], iconAnchor:[17,33] });
const IRAN_BOUNDS: [[number,number],[number,number]] = [[IRAN.minLat-0.5,IRAN.minLng-0.5],[IRAN.maxLat+0.5,IRAN.maxLng+0.5]];
function MapResize(){const map=useMap();useEffect(()=>{const t=window.setTimeout(()=>map.invalidateSize(),250);return()=>window.clearTimeout(t)},[map]);return null;}
function MapClick({onPick}:{onPick:(lat:number,lng:number)=>void}){useMapEvents({click:e=>onPick(e.latlng.lat,e.latlng.lng)});return null;}
function MapFly({target}:{target:{lat:number;lng:number;zoom?:number}|null}){const map=useMap();useEffect(()=>{if(target)map.flyTo([target.lat,target.lng],target.zoom??Math.max(map.getZoom(),13),{duration:.8})},[target,map]);return null;}
function CoordinateMapPicker({lat,lng,onChange}:{lat:number|string|null;lng:number|string|null;onChange:(lat:number,lng:number)=>void}) {
  const selectedLat=lat==null||lat===""||isNaN(Number(lat))?null:Number(lat);const selectedLng=lng==null||lng===""||isNaN(Number(lng))?null:Number(lng);
  const hasPoint=selectedLat!=null&&selectedLng!=null&&inIran(selectedLat,selectedLng);
  const [target,setTarget]=useState<{lat:number;lng:number;zoom?:number}|null>(null);
  const [search,setSearch]=useState("");const [results,setResults]=useState<any[]>([]);const [searching,setSearching]=useState(false);const [error,setError]=useState("");
  const pick=(la:number,lo:number)=>{if(!inIran(la,lo)){setError("فقط نقاط داخل محدوده ایران قابل انتخاب است.");return false}setError("");onChange(Number(la.toFixed(6)),Number(lo.toFixed(6)));return true};
  const findAddress=async()=>{const q=search.trim();if(q.length<2){setError("برای جستجو، حداقل دو نویسه از نشانی را وارد کنید.");return}setSearching(true);setError("");try{const p=new URLSearchParams({q,format:"json",countrycodes:"ir",limit:"6","accept-language":"fa",viewbox:`${IRAN.minLng},${IRAN.maxLat},${IRAN.maxLng},${IRAN.minLat}`,bounded:"1"});const r=await fetch(`https://nominatim.openstreetmap.org/search?${p}`);if(!r.ok)throw new Error();const d=await r.json();setResults(Array.isArray(d)?d:[]);if(!d?.length)setError("نشانی موردنظر در ایران پیدا نشد.")}catch{setError("جستجوی نشانی انجام نشد. اتصال اینترنت را بررسی کنید.")}finally{setSearching(false)}};
  const pickResult=(r:any)=>{const la=Number(r.lat),lo=Number(r.lon);if(pick(la,lo)){setTarget({lat:la,lng:lo,zoom:16});setResults([])}};
  const flyManual=()=>{if(hasPoint)setTarget({lat:selectedLat!,lng:selectedLng!,zoom:15})};
  const fmt=(v:number)=>new Intl.NumberFormat("fa-IR",{maximumFractionDigits:6}).format(v);
  return <section className="map-picker wide" aria-label="مختصات جغرافیایی یک نقطه از ملک"><div className="map-picker-heading"><div><b>مختصات جغرافیایی یک نقطه از ملک <span className="required">*</span></b><small>نشانی را جستجو کنید یا روی نقشه ایران کلیک کنید؛ نشانگر را هم می‌توانید بکشید و جابه‌جا کنید.</small></div>{hasPoint&&<button type="button" className="secondary compact" onClick={flyManual}><MapPin size={14}/> نمایش نقطه</button>}</div>
   <div className="map-search"><Search size={16}/><input value={search} onChange={e=>{setSearch(e.target.value);setError("")}} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();findAddress()}}} placeholder="جستجوی نشانی (مثلاً: تهران، خیابان ولیعصر)"/><button type="button" className="secondary compact" disabled={searching} onClick={findAddress}>{searching?"در حال جستجو…":"جستجو"}</button>{results.length>0&&<ul className="map-results">{results.map((r,i)=><li key={i} onClick={()=>pickResult(r)}><MapPin size={14}/>{r.display_name}</li>)}</ul>}</div>{error&&<ErrorBox text={error}/>}
  <div className="leaflet-box"><MapContainer center={hasPoint?[selectedLat!,selectedLng!]:[32.4,53.7]} zoom={hasPoint?14:5} minZoom={5} maxZoom={18} maxBounds={IRAN_BOUNDS} maxBoundsViscosity={1} scrollWheelZoom style={{height:"100%",width:"100%"}}><TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><MapResize/><MapClick onPick={pick}/><MapFly target={target}/>{hasPoint&&<Marker position={[selectedLat!,selectedLng!]} icon={pinIcon} draggable eventHandlers={{dragend:e=>{const p=(e.target as L.Marker).getLatLng();pick(p.lat,p.lng)}}}/>}</MapContainer></div>
  <div className="map-picker-footer"><span>© OpenStreetMap contributors</span><b>{hasPoint?`عرض ${fmt(selectedLat!)} · طول ${fmt(selectedLng!)}`:"هنوز نقطه‌ای انتخاب نشده است"}</b></div></section>;
}

function RecordModal({record,service,role,onClose,onEdit,onChanged,toast,refreshKey}:{refreshKey:number;record:RecordItem;service:typeof services[number];role:string;onClose:()=>void;onEdit:()=>void;onChanged:(r:RecordItem)=>void;toast:(s:string)=>void}) {
 const [data,setData]=useState(record);const [busy,setBusy]=useState(false);const [err,setErr]=useState("");const [otp,setOtp]=useState("");const [devOtp,setDevOtp]=useState("");const [action,setAction]=useState("");const [fields,setFields]=useState<Record<string,string>>({});const canManage=["admin","operator","applicant"].includes(role);const path=`/api/${service.key}/${record.id}`;
 const reload=useCallback(async()=>{const d=await api<any>(path);setData(d.request||d)},[path]);
   const act=async(url:string,body?:any,method="POST")=>{setBusy(true);setErr("");try{let d=await api<any>(`${path}${url}`,json(method,body));if(url==="/pay"&&Number(d.request?.dueAmount||0)===0&&["draft","returned"].includes(d.request?.status)){try{d=await api<any>(`${path}/submit`,json("POST"))}catch(sendError:any){const latest=await api<any>(path);setData(latest.request||latest);setErr([msgOf(sendError),...errorFields(sendError)].join(" · "));setAction("");return}}if(d.request)setData(d.request);else await reload();if(d.devOtp)setDevOtp(d.devOtp);toast(d.message||"عملیات انجام شد");setAction("")}catch(e:any){setErr([msgOf(e),...errorFields(e)].join(" · "));try{await reload()}catch{}}finally{setBusy(false)}};
 useEffect(()=>{reload().catch(e=>setErr(msgOf(e)))},[reload,refreshKey]); // بعد از هر عملیات/بروزرسانی خودکار، پرونده باز هم بروز شود
 const upload=async(kind:string,file?:File,location?:{lat:number;lng:number})=>{if(!file)return;const fd=new FormData();fd.append("file",file);fd.append("kind",kind);if(location){fd.append("lat",String(location.lat));fd.append("lng",String(location.lng))}const d=await api<any>("/api/files",{method:"POST",body:fd});return d.file?.id};
 const actionForm=()=>{
  if(action==="otp")return <div className="action-card"><h3>تأیید رضایت متقاضی</h3><p className="field-note legal-note">ماده ۱۴- کارگزاری پس از دریافت رمز یکبارمصرف از متقاضی، آن را به سازمان ارسال می‌نماید. سازمان رمز دریافتی از کارگزاری را با رمز ارسالی به متقاضی تطبیق می‌دهد و در صورت مطابقت مجوز ادامه‌دادن فرایند را صادر می‌کند و اطلاعات ادعای درج شده مرتبط با کد رهگیری ارسال شده را به کارگزاری ارسال می‌کند.</p><Input label="رمز یکبارمصرف" required value={otp} onChange={setOtp}/>{devOtp&&<div className="inline-note">کد محیط توسعه: <b>{devOtp}</b></div>}<button className="primary" disabled={busy} onClick={()=>act("/consent/verify",{otp:asciiDigits(otp)})}>تأیید رمز</button><button className="text-button" onClick={()=>act("/consent/resend")}>ارسال دوباره رمز</button></div>;
  if(action==="expert")return <div className="action-card"><h3>ثبت نظر کارشناس</h3><SelectInput label="نظر کارشناس مبنی بر احراز نمایندگی" required hint="در صورت عدم احراز نمایندگی توسط کارشناس، ادامه فرایند انجام نخواهد شد." value={fields.opinion||"verified"} onChange={v=>setFields({...fields,opinion:v})} options={[{value:"verified",label:"نمایندگی احراز شد"},{value:"not_verified",label:"نمایندگی احراز نشد"}]}/><Input label="توضیحات کارشناس" value={fields.notes||""} onChange={v=>setFields({...fields,notes:v})}/><button className="primary" onClick={()=>act("/expert-review",fields)}>ثبت نظر</button></div>;
  if(action==="cancel")return <div className="action-card"><h3>لغو درخواست</h3><Input label="علت لغو" required value={fields.reason||""} onChange={v=>setFields({...fields,reason:v})}/><button className="danger" onClick={()=>act("/cancel",{reason:fields.reason})}>تأیید لغو درخواست</button></div>;
  if(action==="stage3")return <JsonStage3 record={data} service={service.key} onSubmit={body=>act(service.key==="claims"?"/stage3":"/certificate",body)} />;
  if(action==="survey")return <SurveyForm onSubmit={async(body)=>{try{const position=await new Promise<GeolocationPosition>((resolve,reject)=>navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:true,timeout:15000}));const gps={lat:position.coords.latitude,lng:position.coords.longitude};const photoFileIds=[];for(const f of body.photos){const id=await upload("survey_photo",f,gps);if(id)photoFileIds.push(id)}const mapFileId=await upload("map_file",body.mapFile);await act("/survey",{photoFileIds,mapFileId,descriptiveInfo:body.info})}catch(e:any){setErr(e.message||"برای بارگذاری عکس‌ها دسترسی موقعیت مکانی لازم است.")}}}/>;
  if(action==="checkin")return <div className="action-card"><h3>ثبت حضور در محل</h3><p>موقعیت فعلی دستگاه با GPS دریافت می‌شود و باید حداکثر ۵۰۰ متر با ملک فاصله داشته باشد.</p><button className="primary" onClick={()=>navigator.geolocation.getCurrentPosition(p=>act("/survey/check-in",{location:{lat:p.coords.latitude,lng:p.coords.longitude}}),e=>setErr(e.message),{enableHighAccuracy:true,timeout:15000})}>دریافت موقعیت و ثبت حضور</button></div>;
  if(action==="govfee")return <div className="action-card"><h3>اعلام پرداخت حقوق دولتی</h3><p>مبلغ: <b>{money(data.orgData?.governmentFee)}</b></p><Input label="شماره فیش واریز به خزانه" required value={fields.reference||""} onChange={v=>setFields({...fields,reference:v})}/><button className="primary" onClick={()=>act("/gov-fee",fields)}>ثبت پرداخت دولتی</button></div>;
  if(action==="guidance")return <div className="action-card"><h3>راهنمایی ثبتی</h3><Input label="اقدام قانونی لازم" value={fields.legalActionType||""} onChange={v=>setFields({...fields,legalActionType:v})}/><Input label="فرایند انجام اقدام" value={fields.process||""} onChange={v=>setFields({...fields,process:v})}/><Input label="مدارک موردنیاز (با ویرگول جدا شود)" value={fields.requiredDocuments||""} onChange={v=>setFields({...fields,requiredDocuments:v})}/><Input label="هزینه (ریال)" type="number" value={fields.fee||0} onChange={v=>setFields({...fields,fee:v})}/><button className="primary" onClick={()=>act("/guidance",{...fields,requiredDocuments:String(fields.requiredDocuments||"").split(/[،,]/).filter(Boolean),fee:Number(fields.fee||0),providedBy:"expert"})}>ثبت راهنمایی</button></div>;
  if(action==="approval")return <div className="action-card"><h3>نظر متقاضی درباره نقشه</h3><Input label="توضیحات (اختیاری)" value={fields.notes||""} onChange={v=>setFields({...fields,notes:v})}/><button className="primary" onClick={()=>act("/applicant-approval",{approved:true,notes:fields.notes})}>تأیید نقشه</button><button className="danger" onClick={()=>act("/applicant-approval",{approved:false,notes:fields.notes})}>درخواست اصلاح</button></div>;
  if(action==="finalcost")return <div className="action-card"><h3>تعیین هزینه نهایی (ماده ۱۸)</h3><Input label="هزینه نهایی (ریال)" type="number" value={fields.finalAmount||data.feeAmount||0} onChange={v=>setFields({...fields,finalAmount:v})}/><Input label="دلیل تغییر هزینه" value={fields.reason||""} onChange={v=>setFields({...fields,reason:v})}/><button className="primary" onClick={()=>act("/final-cost",{...fields,finalAmount:Number(fields.finalAmount)})}>ثبت هزینه نهایی</button></div>;
  if(action==="pay")return <div className="action-card"><h3>پرداخت هزینه</h3><p>مبلغ قابل پرداخت: <b>{money(data.dueAmount)}</b></p><Input label="شناسه پرداخت (اختیاری)" value={fields.reference||""} onChange={v=>setFields({...fields,reference:v})}/><button className="primary" onClick={()=>act("/pay",fields)}>پرداخت و ثبت رسید</button><small>پرداخت در محیط فعلی طبق API شبیه‌سازی می‌شود.</small></div>;
  return null;
 };
 const buttons:any[]=[];if(["draft","returned"].includes(data.status)&&canManage){if(data.dueAmount>0)buttons.push(["پرداخت و ارسال به سازمان","pay"]);else if(data.status==="draft")buttons.push(["ارسال به سازمان","submit"]);buttons.unshift(["ویرایش درخواست","edit"]);}
 if(data.status==="awaiting_consent"&&canManage)buttons.push(["ثبت رضایت با رمز","otp"],["ارسال دوباره رمز","resend"]);
 if(data.status==="expert_review"&&["admin","legal_expert"].includes(role))buttons.push(["ثبت نظر کارشناس","expert"]);
 if(data.status==="surveying"&&["admin","surveyor"].includes(role))buttons.push(["ثبت موقعیت محل","checkin"],["ثبت نقشه‌برداری","survey"]);
 if(data.status==="awaiting_applicant_approval"&&canManage)buttons.push(["تأیید / اصلاح نقشه","approval"]);
 if(service.key==="maps"&&["surveying","awaiting_applicant_approval"].includes(data.status)&&["admin","operator"].includes(role))buttons.push(["هزینه نهایی","finalcost"]);
 if(data.status==="awaiting_applicant_approval"&&canManage)buttons.push(["پرداخت مابه‌التفاوت","pay"],["ارسال به سازمان","finalize"]);
 if(data.status==="stage3"&&canManage)buttons.push(["تکمیل مرحله سه","stage3"]);
 if(data.status==="completed"&&data.dueAmount>0&&canManage)buttons.push(["پرداخت هزینه راهنمایی","pay"]);
 if(data.status==="awaiting_gov_fee"&&canManage)buttons.push(["ثبت حقوق دولتی","govfee"]);
 if(data.status==="completed"&&service.key==="claims"&&["admin","operator","legal_expert"].includes(role))buttons.push(["راهنمایی ثبتی","guidance"]);
 if(!["completed","cancelled","expert_rejected"].includes(data.status)&&canManage)buttons.push(["لغو درخواست","cancel"]);
 const doSimple=async(kind:string)=>{if(kind==="edit"){onEdit();return}if(kind==="resend"){await act("/consent/resend");return}if(kind==="submit"){await act("/submit");return}if(kind==="finalize"){await act("/finalize");return}setAction(kind)};
 return <ModalShell title={`پرونده ${data.requestNumber||`#${data.id}`}`} onClose={onClose} wide><div className="record-detail"><div className="detail-status"><span className={`status ${data.status==="completed"?"green":"amber"}`}><i/>{data.statusLabel||label(data.status)}</span><span>{data.serviceLabel||service.title}</span></div>{err&&<ErrorBox text={err}/>}<div className="detail-grid">{[["شماره درخواست",data.requestNumber],["کد رهگیری",data.trackingCode],["کد ملی متقاضی",data.applicantNationalCode],["موبایل متقاضی",data.applicantMobile],["نوع درخواست",data.stage1?.claimType?label(data.stage1.claimType):service.singular],["تاریخ ثبت",dateLabel(data.createdAt)],["هزینه خدمت",money(data.feeAmount)],["هزینه کارشناس",money(data.expertFeeAmount)],["پرداخت‌شده",money(data.paidAmount)],["مانده قابل پرداخت",money(data.dueAmount)],["شماره رهگیری نقشه",data.mapTrackingCode],["شماره رهگیری ادعا",data.claimTrackingCode]].map(([k,v])=><div key={k}><small>{k}</small><b>{v||"—"}</b></div>)}</div>
 {data.validationErrors?.length>0&&<div className="error-box"><b>موارد اصلاحی اعلام‌شده توسط سازمان</b>{data.validationErrors.map((x:any,i:number)=><p key={i}><b>{fieldLabel(x.field||"")}</b>{x.field?": ":""}{faText(x.message)}</p>)}</div>}
 {data.orgData?.map&&<section className="detail-section"><h3>اطلاعات نقشه مرتبط</h3><InfoList data={data.orgData.map} labels={{trackingCode:"کد رهگیری نقشه",registeredAt:"تاریخ ثبت نقشه"}}/></section>}{data.orgData?.claim&&<section className="detail-section"><h3>اطلاعات ادعای مرتبط</h3><InfoList data={data.orgData.claim} labels={{trackingCode:"کد رهگیری درج ادعا",registeredAt:"تاریخ درج ادعا"}}/></section>}
 {data.survey?.descriptiveInfo&&<section className="detail-section"><h3>اطلاعات توصیفی نقشه</h3><InfoList data={data.survey.descriptiveInfo}/></section>}
 {data.files?.length>0&&<section className="detail-section"><h3>پیوست‌ها</h3><div className="file-list">{data.files.map((f:any)=><button key={f.id} className="secondary" onClick={async()=>{try{const s=getSession();const headers:Record<string,string>={};if(s?.token)headers.Authorization=`Bearer ${s.token}`;if(s?.sessionToken)headers["x-session-token"]=s.sessionToken;const res=await fetch(`${getApiBase()}/api/files/${f.id}`,{headers,credentials:"include"});if(!res.ok)throw new Error("دریافت فایل انجام نشد");const blob=await res.blob();const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=f.originalName||`file-${f.id}`;a.click();URL.revokeObjectURL(url)}catch(e:any){setErr(msgOf(e))}}}><FileText size={16}/>{f.originalName||`${label(f.kind)} #${f.id}`}</button>)}</div></section>}
 <section className="detail-section"><h3>تاریخچه پرونده</h3>{data.events?.length?<div className="timeline">{data.events.map((ev:any)=><div key={ev.id}><i/><b>{label(ev.action)}</b><span>{ev.note||""}</span><small>{dateLabel(ev.createdAt)} · {ev.actor?.fullName||"سامانه"}{ev.actor?.role?` (${roleLabels[ev.actor.role]||ev.actor.role})`:""}</small></div>)}</div>:<p className="muted">رویدادی ثبت نشده است.</p>}</section>
 <section className="detail-section"><h3>پرداخت‌ها</h3>{data.payments?.length?<ResponsiveTable<any> rows={data.payments} rowKey={p=>p.id} columns={[{label:"نوع",render:p=>label(p.type)},{label:"مبلغ",render:p=>money(p.amount)},{label:"وضعیت",render:p=>label(p.status)},{label:"شناسه",render:p=>p.reference||"—"},{label:"تاریخ",render:p=>dateLabel(p.createdAt)}]}/>:<p className="muted">پرداختی ثبت نشده است.</p>}</section>
 {actionForm()}<section className="action-buttons"><h3>عملیات مجاز در این مرحله</h3>{buttons.length?buttons.map(([title,kind])=><button key={kind} className={kind==="cancel"?"danger":"secondary"} disabled={busy} onClick={()=>doSimple(kind)}>{title}</button>):<p className="muted">در این مرحله عملیاتی برای نقش شما در دسترس نیست.</p>}</section>
 <div className="form-actions"><button className="secondary" onClick={onClose}>بستن پرونده</button></div></div></ModalShell>;
}

function JsonStage3({record,service,onSubmit}:{record:RecordItem;service:ServiceKey;onSubmit:(v:any)=>Promise<void>|void}) {
  const [error,setError]=useState(""); const [base,setBase]=useState<any>({}); const [busy,setBusy]=useState(false); const [file,setFile]=useState<File|null>(null);
  const [certificate,setCertificate]=useState<any>({claimInfoConfirmed:false,authority:"",issueDate:"",actionType:"",certificateUniqueId:""});
  const [claimForm,setClaimForm]=useState<any>(()=>({mapApproved:false,property:{propertyType:record.orgData?.map?.property?.propertyType||"",usage:record.orgData?.map?.property?.usage||"",mainPlate:"",subPlate:""},documents:[{docType:"",number:"",date:"",parties:[{personType:"",name:"",nationalId:"",birthOrEstablishmentDate:"",fatherName:"",role:""}],file:null}],ownership:{ownershipType:"",othersHaveEasement:false,totalShares:"",partShares:"",shareText:"",easements:[]},easement:{easementType:"",address:"",description:""},usufruct:{transferorPersonType:"",transferorId:"",transferorName:"",startDate:"",usufructType:"",lifetime:{basisNationalCode:"",basisBirthDate:""},raqabi:{startDate:"",endDate:""}},benefitsOwnership:{ownershipType:"",transferorPersonType:"",transferorId:"",transferorName:"",startDate:"",endDate:""}}));
  const claimType=record.stage1?.claimType||"ownership";
  useEffect(()=>{api<any>(`/api/${service}/base-info`).then(setBase).catch(e=>setError(msgOf(e)))},[service]);
  const setClaim=(path:string,value:any)=>setClaimForm((current:any)=>{const keys=path.split(".");const update=(node:any,index:number):any=>{if(index===keys.length)return value;const key=keys[index];if(Array.isArray(node))return node.map((item:any,i:number)=>i===Number(key)?update(item,index+1):item);return {...(node||{}),[key]:update(node?.[key],index+1)}};return update(current,0)});
  const enumSelect=(key:string)=>(base[key]||[]).map((item:any)=>typeof item==="string"?{value:item,label:label(item)}:item);
  const uploadFile=async(kind:string,uploadFile:File)=>{const fd=new FormData();fd.append("file",uploadFile);fd.append("kind",kind);const result=await api<any>("/api/files",{method:"POST",body:fd});return result.file?.id};
  const submit=async()=>{if(busy)return;setBusy(true);setError("");try{
    if(service==="action-certificates"){
      if(!certificate.claimInfoConfirmed)throw new Error("اطلاعات ادعای درج شده، باید مورد تأیید متقاضی باشد.");
      if(!certificate.authority||!certificate.actionType||!certificate.issueDate)throw new Error("مرجع اقدام، تاریخ صدور گواهی اقدام و نوع اقدام الزامی است (ماده ۱۶).");
      if(!file)throw new Error("تصویر گواهی اقدام الزامی است (ماده ۱۶).");
      const certificateFileId=await uploadFile("action_certificate",file);
      await onSubmit({...certificate,certificateFileId});return;
    }
    if(!claimForm.mapApproved)throw new Error("آیا نقشه مورد تأیید متقاضی است؟ (ماده ۱۵).");
    if(!claimForm.property.propertyType||!claimForm.property.usage)throw new Error("نوع ملک و کاربری الزامی است (ماده ۱۶).");
    if(!claimForm.documents.length||claimForm.documents.some((doc:any)=>!doc.docType||!doc.file||!doc.parties.length||doc.parties.some((party:any)=>!party.personType||!party.name||!party.role)))throw new Error("نوع مستند، تصویر مستند و اطلاعات اصحاب مستند الزامی است (ماده ۱۷).");
    const body:any={mapApproved:true,property:clean(claimForm.property),documents:claimForm.documents.map((doc:any)=>({...clean({docType:doc.docType,number:doc.number}),date:doc.date?toGregorianDate(doc.date):undefined,parties:doc.parties.map((party:any)=>({...clean(party),birthOrEstablishmentDate:party.birthOrEstablishmentDate?toGregorianDate(party.birthOrEstablishmentDate):undefined}))}))};
    if(claimType==="ownership"){
      const ownership={...claimForm.ownership,easements:claimForm.ownership.othersHaveEasement?claimForm.ownership.easements:[]};
      if(!ownership.ownershipType)throw new Error("نوع مالکیت مورد ادعا الزامی است (ماده ۱۸).");
      const hasTotal=ownership.totalShares!=="";const hasPart=ownership.partShares!=="";
      if(hasTotal!==hasPart)throw new Error("تعداد سهم کل و تعداد سهم جزء باید با هم وارد شوند (ماده ۱۸).");
      if(hasTotal&&hasPart&&Number(ownership.partShares)>Number(ownership.totalShares))throw new Error("سهم جزء نمی‌تواند بیشتر از سهم کل باشد (ماده ۱۸).");
      if(hasTotal&&hasPart&&ownership.shareText)throw new Error("در صورتی که تعداد سهم کل و جزء اخذ شده باشد، متن سهم نباید ارسال شود (ماده ۱۸).");
      if(!hasTotal&&!hasPart&&!ownership.shareText)throw new Error("در صورتی که تعداد سهم کل و جزء اخذ نشده باشد، متن سهم الزامی است (تبصره ۱ ماده ۱۸).");
      if(ownership.othersHaveEasement&&(!ownership.easements.length||ownership.easements.some((item:any)=>!item.easementType||!item.address||!item.description)))throw new Error("اطلاعات هر حق ارتفاق (نوع، آدرس ملک صاحب حق، شرح) الزامی است (تبصره ۲ ماده ۱۸).");
      body.ownership={...clean(ownership),totalShares:hasTotal?Number(ownership.totalShares):undefined,partShares:hasPart?Number(ownership.partShares):undefined};
    }else if(claimType==="easement"){
      const item=claimForm.easement;if(!item.easementType||!item.address||!item.description)throw new Error("نوع حق ارتفاق، آدرس ملک مجاور و شرح ارتفاق الزامی است (ماده ۱۹).");body.easement=item;
    }else if(claimType==="usufruct"){
      const item={...claimForm.usufruct};if(!item.transferorPersonType||!item.transferorId||!item.transferorName||!item.startDate||!item.usufructType)throw new Error("اطلاعات انتقال‌دهنده حق، مبدأ زمانی ایجاد حق و نوع حق انتفاع الزامی است (ماده ۲۰).");
      if(item.usufructType==="lifetime"&&(!item.lifetime.basisNationalCode||!item.lifetime.basisBirthDate))throw new Error("کد ملی و تاریخ تولد شخص مبنای عمری الزامی است (تبصره ۱ ماده ۲۰).");
      if(item.usufructType==="raqabi"&&(!item.raqabi.startDate||!item.raqabi.endDate))throw new Error("مبدأ و انقضای زمانی حق انتفاع الزامی است (تبصره ۲ ماده ۲۰).");
      body.usufruct={...item, startDate:toGregorianDate(item.startDate), lifetime:item.usufructType==="lifetime"?{...item.lifetime,basisBirthDate:toGregorianDate(item.lifetime.basisBirthDate)}:undefined, raqabi:item.usufructType==="raqabi"?{startDate:toGregorianDate(item.raqabi.startDate),endDate:toGregorianDate(item.raqabi.endDate)}:undefined};
    }else{
      const item=claimForm.benefitsOwnership;if(!item.ownershipType||!item.transferorPersonType||!item.transferorId||!item.transferorName||!item.startDate||!item.endDate)throw new Error("اطلاعات مالکیت منافع الزامی است (ماده ۲۱).");body.benefitsOwnership={...item,startDate:toGregorianDate(item.startDate),endDate:toGregorianDate(item.endDate)};
    }
    for(let i=0;i<claimForm.documents.length;i++)body.documents[i].fileId=await uploadFile("claim_document",claimForm.documents[i].file);
    await onSubmit(body);
  }catch(e:any){setError(e instanceof SyntaxError?"اطلاعات واردشده معتبر نیست.":msgOf(e))}finally{setBusy(false)}};
  if(service==="action-certificates") {
    const claim=record.orgData?.claim;
    const claimProperty=claim?.property||{};
    return <div className="action-card certificate-form">
      <header className="certificate-form-heading">
        <h3>درج گواهی اقدام موضوع ماده ۱۰ قانون الزام به ثبت رسمی معاملات اموال غیرمنقول</h3>
      </header>

      <section className="certificate-group" aria-labelledby="certificate-claim-title">
        <div className="certificate-group-heading">
          <div><h4 id="certificate-claim-title">تأیید اطلاعات ادعا <small>ماده ۱۵</small></h4></div>
        </div>
        {claim ? <div className="certificate-claim-summary">
          <div><small>کد رهگیری ادعا</small><b>{claim.trackingCode||record.claimTrackingCode||"—"}</b></div>
          <div><small>کد ملی مدعی</small><b>{claim.claimantNationalCode||"—"}</b></div>
          <div><small>تاریخ درج ادعا</small><b>{dateLabel(claim.registeredAt)}</b></div>
          <div><small>نوع ادعا</small><b>{label(claim.claimType)}</b></div>
          <div><small>کد رهگیری نقشه</small><b>{claim.mapTrackingCode||"—"}</b></div>
          {Object.entries(claimProperty).map(([key,value])=><div key={key}><small>{({propertyType:"نوع ملک",usage:"کاربری ملک",ownershipType:"نوع مالکیت",approximateArea:"مساحت تقریبی ملک",postalCode:"کد پستی",address:"نشانی ملک",province:"استان",county:"شهرستان",city:"شهر/روستا",location:"موقعیت جغرافیایی",lat:"عرض جغرافیایی",lng:"طول جغرافیایی",hasBuildings:"ملک اعیانی دارد؟",annexCount:"تعداد منضمات (از قبیل پارکینگ و انباری)",grantAccess:"اعطای دسترسی به دیگران",accessList:"فهرست اشخاص دارای دسترسی",surveyorNationalCode:"کد ملی کارشناس نقشه برداری"} as Record<string,string>)[key]||key}</small><b>{displayValue(value)}</b></div>)}
        </div> : <p className="certificate-empty-claim">اطلاعات ادعای مرتبط در پاسخ سازمان برای این پرونده ثبت نشده است.</p>}
        <SelectInput label="آیا اطلاعات ادعای درج شده مورد تأیید متقاضی است؟" required value={String(certificate.claimInfoConfirmed)} onChange={v=>setCertificate({...certificate,claimInfoConfirmed:v==="true"})} options={[{value:"true",label:"بلی"},{value:"false",label:"خیر"}]} hint="اطلاعات ادعای درج شده، باید مورد تأیید متقاضی باشد."/>
      </section>

      <section className="certificate-group" aria-labelledby="certificate-details-title">
        <div className="certificate-group-heading">
          <div><h4 id="certificate-details-title">اطلاعات گواهی اقدام <small>ماده ۱۶</small></h4></div>
        </div>
        <div className="form-grid certificate-fields">
          <SelectInput label="مرجع اقدام" required value={certificate.authority} onChange={v=>setCertificate({...certificate,authority:v})} options={base.actionAuthorities||[]}/>
          <SelectInput label="نوع اقدام" required value={certificate.actionType} onChange={v=>setCertificate({...certificate,actionType:v})} options={base.actionTypes||[]}/>
          <DateInput label="تاریخ صدور گواهی اقدام" required pastOnly value={certificate.issueDate} onChange={v=>setCertificate({...certificate,issueDate:v})}/>
          <Input label="شناسه یکتا گواهی اقدام" value={certificate.certificateUniqueId} onChange={v=>setCertificate({...certificate,certificateUniqueId:v})} maxLength={100}/>
        </div>
      </section>

      <section className="certificate-group" aria-labelledby="certificate-attachment-title">
        <div className="certificate-group-heading">
          <div><h4 id="certificate-attachment-title">تصویر گواهی اقدام</h4></div>
        </div>
        <FileInput label="تصویر گواهی اقدام" required accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={setFile}/>
      </section>

      <p className="field-note legal-note">ماده ۱۷- در صورت تأیید تمامی کنترل‌های مذکور، گواهی اقدام در سامانه موضوع ماده ۱۰ قانون توسط سازمان به صورت سیستمی و بدون دخالت عامل انسانی درج شده و کد رهگیری گواهی اقدام از طریق پیامک به متقاضی ارسال می‌شود.</p>
      {error&&<ErrorBox text={error}/>}<button className="primary" disabled={busy} onClick={submit}>{busy?"در حال ارسال…":"ثبت گواهی اقدام"}</button>
    </div>;
  }
  const documentField=(doc:any,index:number)=>{
    const setDoc=(key:string,value:any)=>setClaimForm((current:any)=>({...current,documents:current.documents.map((item:any,i:number)=>i===index?{...item,[key]:value}:item)}));
    const updateParty=(partyIndex:number,key:string,value:any)=>setClaimForm((current:any)=>({...current,documents:current.documents.map((item:any,i:number)=>i===index?{...item,parties:item.parties.map((party:any,j:number)=>j===partyIndex?{...party,[key]:value}:party)}:item)}));
    return <section className="claim-editor-group" key={index}><header><h5>مستند ادعا {new Intl.NumberFormat("fa-IR").format(index+1)}</h5>{claimForm.documents.length>1&&<button type="button" className="text-button" onClick={()=>setClaimForm((current:any)=>({...current,documents:current.documents.filter((_:any,i:number)=>i!==index)}))}>حذف مستند</button>}</header><div className="form-grid"><SelectInput label="نوع مستند" required value={doc.docType} onChange={v=>setDoc("docType",v)} options={enumSelect("documentTypes")}/><Input label="شماره سند" value={doc.number} onChange={v=>setDoc("number",v)}/><DateInput label="تاریخ تنظیم سند" value={doc.date} onChange={v=>setDoc("date",v)}/><FileInput label="تصویر سند" required accept=".jpg,.jpeg,.png,.webp,.pdf" onChange={v=>setDoc("file",v)}/></div><h6>اصحاب مستند</h6>{doc.parties.map((party:any,partyIndex:number)=><div className="form-grid claim-party" key={partyIndex}><SelectInput label="نوع شخص" required value={party.personType} onChange={v=>updateParty(partyIndex,"personType",v)} options={enumSelect("personTypes")}/><Input label="نام (و نام خانوادگی)" required value={party.name} onChange={v=>updateParty(partyIndex,"name",v)}/><Input label="شماره یا شناسه ملی" value={party.nationalId} onChange={v=>updateParty(partyIndex,"nationalId",v)}/><DateInput label="تاریخ تولد / تأسیس" value={party.birthOrEstablishmentDate} onChange={v=>updateParty(partyIndex,"birthOrEstablishmentDate",v)}/><Input label="نام پدر" value={party.fatherName} onChange={v=>updateParty(partyIndex,"fatherName",v)}/><SelectInput label="نقش" required value={party.role} onChange={v=>updateParty(partyIndex,"role",v)} options={enumSelect("documentPartyRoles")}/>{doc.parties.length>1&&<button type="button" className="text-button" onClick={()=>setDoc("parties",doc.parties.filter((_:any,i:number)=>i!==partyIndex))}>حذف صاحب مستند</button>}</div>)}<button type="button" className="secondary" onClick={()=>setDoc("parties",[...doc.parties,{personType:"",name:"",nationalId:"",birthOrEstablishmentDate:"",fatherName:"",role:""}])}>افزودن صاحب مستند</button></section>;
  };
  const ownership=claimForm.ownership;const usufruct=claimForm.usufruct;const benefits=claimForm.benefitsOwnership;
  return <div className="action-card claim-stage3-form"><header className="certificate-form-heading"><h3>تکمیل مرحله سه ادعا</h3><p>مواد ۱۵ تا ۲۱ سند الزامات درج ادعا</p></header>
    <section className="certificate-group"><div className="certificate-group-heading"><span className="certificate-step">۱۵</span><div><h4>تأیید نقشه</h4><p>متقاضی نقشه و اطلاعات توصیفی را تأیید می‌کند.</p></div></div><div className="certificate-claim-summary">{record.orgData?.map?.trackingCode&&<div><small>کد رهگیری نقشه</small><b>{record.orgData.map.trackingCode}</b></div>}{record.orgData?.map?.property&&Object.entries(record.orgData.map.property).map(([key,value])=><div key={key}><small>{({province:"استان",county:"شهرستان",city:"شهر/روستا",address:"نشانی ملک",propertyType:"نوع ملک",usage:"کاربری ملک",approximateArea:"مساحت تقریبی ملک",ownershipType:"نوع مالکیت",postalCode:"کد پستی",location:"موقعیت جغرافیایی",hasBuildings:"ملک اعیانی دارد؟",annexCount:"تعداد منضمات (از قبیل پارکینگ و انباری)",grantAccess:"اعطای دسترسی به دیگران",accessList:"فهرست اشخاص دارای دسترسی",surveyorNationalCode:"کد ملی کارشناس نقشه برداری"} as Record<string,string>)[key]||key}</small><b>{displayValue(value)}</b></div>)}</div><label className="certificate-confirmation"><input type="checkbox" required checked={claimForm.mapApproved} onChange={e=>setClaim("mapApproved",e.target.checked)}/><span>آیا نقشه مورد تأیید متقاضی است؟ <small>(ماده ۱۵)</small></span></label></section>
    <section className="certificate-group"><div className="certificate-group-heading"><span className="certificate-step">۱۶</span><div><h4>اطلاعات ملک</h4><p>ماده ۱۶</p></div></div><div className="form-grid"><SelectInput label="نوع ملک" required value={claimForm.property.propertyType} onChange={v=>setClaim("property.propertyType",v)} options={enumSelect("propertyTypes")}/><SelectInput label="کاربری" required value={claimForm.property.usage} onChange={v=>setClaim("property.usage",v)} options={enumSelect("propertyUsages")}/><Input label="پلاک ثبتی اصلی" value={claimForm.property.mainPlate} onChange={v=>setClaim("property.mainPlate",v)}/><Input label="پلاک ثبتی فرعی" value={claimForm.property.subPlate} onChange={v=>setClaim("property.subPlate",v)}/></div></section>
    <section className="certificate-group"><div className="certificate-group-heading"><span className="certificate-step">۱۷</span><div><h4>مستندات ادعا</h4><p>حداقل یک مستند ادعا الزامی است (ماده ۱۷).</p></div></div>{claimForm.documents.map(documentField)}<button type="button" className="secondary" onClick={()=>setClaimForm((current:any)=>({...current,documents:[...current.documents,{docType:"",number:"",date:"",parties:[{personType:"",name:"",nationalId:"",birthOrEstablishmentDate:"",fatherName:"",role:""}],file:null}]}))}>افزودن مستند ادعا</button></section>
    {claimType==="ownership"&&<section className="certificate-group"><div className="certificate-group-heading"><span className="certificate-step">۱۸</span><div><h4>مالکیت عین</h4><p>ماده ۱۸</p></div></div><div className="form-grid"><SelectInput label="نوع مالکیت مورد ادعا" required value={ownership.ownershipType} onChange={v=>setClaim("ownership.ownershipType",v)} options={enumSelect("ownershipTypes")}/><SelectInput label="آیا املاک دیگر حق ارتفاقی روی این ملک دارند؟" required value={String(ownership.othersHaveEasement)} onChange={v=>setClaim("ownership.othersHaveEasement",v==="true")} options={[{value:"true",label:"بله"},{value:"false",label:"خیر"}]}/><Input label="تعداد سهم کل" type="number" value={ownership.totalShares} onChange={v=>setClaim("ownership.totalShares",v)}/><Input label="تعداد سهم جزء" type="number" value={ownership.partShares} onChange={v=>setClaim("ownership.partShares",v)}/><Input label="متن سهم" value={ownership.shareText} onChange={v=>setClaim("ownership.shareText",v)}/></div>{ownership.othersHaveEasement&&<><h5>حق ارتفاق (تبصره ۲ ماده ۱۸)</h5>{ownership.easements.map((item:any,index:number)=><div className="form-grid claim-party" key={index}><SelectInput label="نوع حق ارتفاق" required value={item.easementType} onChange={v=>setClaim(`ownership.easements.${index}.easementType`,v)} options={enumSelect("easementTypes")}/><Input label="آدرس ملک صاحب حق" required value={item.address} onChange={v=>setClaim(`ownership.easements.${index}.address`,v)}/><Input label="شرح ارتفاق" required value={item.description} onChange={v=>setClaim(`ownership.easements.${index}.description`,v)}/><button type="button" className="text-button" onClick={()=>setClaim("ownership.easements",ownership.easements.filter((_:any,i:number)=>i!==index))}>حذف حق ارتفاق</button></div>)}<button type="button" className="secondary" onClick={()=>setClaim("ownership.easements",[...ownership.easements,{easementType:"",address:"",description:""}])}>افزودن حق ارتفاق</button></>}</section>}
    {claimType==="easement"&&<section className="certificate-group"><div className="certificate-group-heading"><span className="certificate-step">۱۹</span><div><h4>حق ارتفاق</h4><p>ماده ۱۹</p></div></div><div className="form-grid"><SelectInput label="نوع حق ارتفاق" required value={claimForm.easement.easementType} onChange={v=>setClaim("easement.easementType",v)} options={enumSelect("easementTypes")}/><Input label="آدرس ملک مجاور" required value={claimForm.easement.address} onChange={v=>setClaim("easement.address",v)}/><Input label="شرح ارتفاق" required value={claimForm.easement.description} onChange={v=>setClaim("easement.description",v)} wide/></div></section>}
    {claimType==="usufruct"&&<section className="certificate-group"><div className="certificate-group-heading"><span className="certificate-step">۲۰</span><div><h4>حق انتفاع</h4><p>ماده ۲۰</p></div></div><div className="form-grid"><SelectInput label="نوع شخص انتقال دهنده حق" required value={usufruct.transferorPersonType} onChange={v=>setClaim("usufruct.transferorPersonType",v)} options={enumSelect("personTypes")}/><Input label="کد یا شناسه ملی انتقال دهنده حق" required value={usufruct.transferorId} onChange={v=>setClaim("usufruct.transferorId",v)}/><Input label="نام (و نام خانوادگی) انتقال دهنده حق" required value={usufruct.transferorName} onChange={v=>setClaim("usufruct.transferorName",v)}/><DateInput label="مبدأ زمانی ایجاد حق" required value={usufruct.startDate} onChange={v=>setClaim("usufruct.startDate",v)}/><SelectInput label="نوع حق انتفاع" required value={usufruct.usufructType} onChange={v=>setClaim("usufruct.usufructType",v)} options={enumSelect("usufructTypes")}/>{usufruct.usufructType==="lifetime"&&<><Input label="کد ملی شخص مبنای عمری" required value={usufruct.lifetime.basisNationalCode} onChange={v=>setClaim("usufruct.lifetime.basisNationalCode",v)}/><DateInput label="تاریخ تولد شخص مبنای عمری" required value={usufruct.lifetime.basisBirthDate} onChange={v=>setClaim("usufruct.lifetime.basisBirthDate",v)}/></>}{usufruct.usufructType==="raqabi"&&<><DateInput label="مبدأ زمانی حق انتفاع" required value={usufruct.raqabi.startDate} onChange={v=>setClaim("usufruct.raqabi.startDate",v)}/><DateInput label="انقضای زمانی حق انتفاع" required value={usufruct.raqabi.endDate} onChange={v=>setClaim("usufruct.raqabi.endDate",v)}/></>}</div></section>}
    {claimType==="benefits_ownership"&&<section className="certificate-group"><div className="certificate-group-heading"><span className="certificate-step">۲۱</span><div><h4>مالکیت منافع</h4><p>ماده ۲۱</p></div></div><div className="form-grid"><SelectInput label="نوع مالکیت منافع مورد ادعا" required value={benefits.ownershipType} onChange={v=>setClaim("benefitsOwnership.ownershipType",v)} options={enumSelect("ownershipTypes")}/><SelectInput label="نوع شخص انتقال دهنده مالکیت منافع" required value={benefits.transferorPersonType} onChange={v=>setClaim("benefitsOwnership.transferorPersonType",v)} options={enumSelect("personTypes")}/><Input label="کد یا شناسه ملی انتقال دهنده مالکیت منافع" required value={benefits.transferorId} onChange={v=>setClaim("benefitsOwnership.transferorId",v)}/><Input label="نام (و نام خانوادگی) انتقال دهنده مالکیت منافع" required value={benefits.transferorName} onChange={v=>setClaim("benefitsOwnership.transferorName",v)}/><DateInput label="مبدأ زمانی ایجاد مالکیت منافع" required value={benefits.startDate} onChange={v=>setClaim("benefitsOwnership.startDate",v)}/><DateInput label="انقضای زمانی مالکیت منافع" required value={benefits.endDate} onChange={v=>setClaim("benefitsOwnership.endDate",v)}/></div></section>}
    {error&&<ErrorBox text={error}/>}<button className="primary" disabled={busy} onClick={submit}>{busy?"در حال ارسال…":"ارسال مرحله سه"}</button>
  </div>;
}
function SurveyForm({onSubmit}:{onSubmit:(body:any)=>void}){
  const [photos,setPhotos]=useState<File[]>([]);
  const [mapFile,setMapFile]=useState<File|null>(null);
  const [infoRows,setInfoRows]=useState([{key:"area",value:""},{key:"perimeter",value:""},{key:"northBoundary",value:""},{key:"southBoundary",value:""},{key:"eastBoundary",value:""},{key:"westBoundary",value:""}]);
  const [err,setErr]=useState("");
  const updateRow=(index:number,key:string,value:string)=>setInfoRows(rows=>rows.map((row,i)=>i===index?{...row,[key]:value}:row));
  return <div className="action-card survey-form">
    <h3>ثبت نتیجه نقشه‌برداری (ماده ۱۷)</h3>
    <label className="form-field"><span className="field-caption">۴ عکس متفاوت از ۴ ضلع ملک</span><input type="file" required accept="image/png,image/jpeg,image/webp" multiple onChange={e=>setPhotos(Array.from(e.target.files||[]))}/>{photos.length>0&&<small>{new Intl.NumberFormat("fa-IR").format(photos.length)} عکس انتخاب شده است.</small>}</label>
    <FileInput label="فایل نقشه (فرمت موجود در سامانه مانا)" required accept=".jpg,.jpeg,.png,.webp,.pdf,.zip,.dwg,.dxf,.json,.kml" onChange={setMapFile}/>
    <section className="survey-info-table"><h4>جدول اطلاعات توصیفی</h4><div className="survey-info-head"><span>کلید</span><span>مقدار</span><span/></div>{infoRows.map((row,index)=><div className="survey-info-row" key={index}><Input label={`کلید ${new Intl.NumberFormat("fa-IR").format(index+1)}`} value={row.key} onChange={value=>updateRow(index,"key",value)}/><Input label={`مقدار ${new Intl.NumberFormat("fa-IR").format(index+1)}`} value={row.value} onChange={value=>updateRow(index,"value",value)}/><button type="button" className="text-button" aria-label="حذف سطر" onClick={()=>setInfoRows(rows=>rows.filter((_,i)=>i!==index))}>حذف</button></div>)}<button type="button" className="secondary" onClick={()=>setInfoRows(rows=>[...rows,{key:"",value:""}])}>افزودن سطر</button></section>
    {err&&<ErrorBox text={err}/>}<button className="primary" onClick={()=>{setErr("");if(photos.length!==4||!mapFile){setErr("چهار عکس از چهار ضلع ملک و فایل نقشه ثبتی الزامی است.");return}const info=Object.fromEntries(infoRows.filter(row=>row.key.trim()).map(row=>[row.key.trim(),row.value]));if(!Object.keys(info).length){setErr("اطلاعات توصیفی نقشه الزامی است.");return}onSubmit({photos,mapFile,info})}}>بارگذاری و ارسال نقشه</button>
  </div>;
}

function UsersWorkspace({refreshKey,toast}:{refreshKey:number;toast:(s:string)=>void}) {
  const [rows,setRows]=useState<User[]>([]); const [roles,setRoles]=useState<any[]>([]); const [search,setSearch]=useState(""); const [page,setPage]=useState(1); const [pagination,setPagination]=useState<any>({}); const [modal,setModal]=useState<User|null|false>(false); const [resetUser,setResetUser]=useState<User|null>(null); const [error,setError]=useState("");
  const load=useCallback(()=>Promise.all([api<any>(`/api/admin/users?search=${encodeURIComponent(search)}&page=${page}&pageSize=20`),api<any>("/api/admin/roles")]).then(([u,r])=>{setRows(u.items||[]);setPagination(u.pagination||{});setRoles(r.roles||[]);setError("")}).catch(e=>setError(msgOf(e))),[search,page]);
  useEffect(()=>{load()},[refreshKey,load]);
  const nameOf=(u:any)=>u?.fullName||`${u?.firstName||""} ${u?.lastName||""}`.trim()||"کاربر";
  // خطای فرم‌ها داخل همان فرم باز نمایش داده می‌شود (فرم بسته نمی‌شود و داده‌ها حفظ می‌شود)
  const fail=(e:any,title:string)=>{if(e&&typeof e==="object"&&e.message)e.message=`${title}: ${e.message}`;throw e};
  const save=async(d:any)=>{setError("");try{if(modal){const r=await api<any>(`/api/admin/users/${modal.id}`,json("PATCH",d));toast(r?.message||`اطلاعات «${nameOf(modal)}» با موفقیت ویرایش شد`)}else{const r=await api<any>("/api/admin/users",json("POST",d));toast(r?.message||`کاربر «${nameOf(d)}» با موفقیت ایجاد شد`)}setModal(false);load()}catch(e:any){fail(e,modal?"ویرایش کاربر انجام نشد":"ایجاد کاربر انجام نشد")}};
  const saveReset=async(password:string)=>{try{const r=await api<any>(`/api/admin/users/${resetUser!.id}/reset-password`,json("POST",{password}));toast(r?.message||`رمز عبور «${nameOf(resetUser)}» بازنشانی شد؛ کاربر در ورود بعدی باید رمز را تغییر دهد`);setResetUser(null);load()}catch(e:any){fail(e,"بازنشانی رمز انجام نشد")}};
  const action=async(u:User,type:string)=>{try{if(type==="delete"){if(!await confirmAction(`کاربر ${u.fullName||u.firstName} حذف شود؟`,"بله، حذف شود"))return;const r=await api<any>(`/api/admin/users/${u.id}`,json("DELETE"));toast(r?.message||`کاربر «${nameOf(u)}» حذف شد`)}else if(type==="status"){const active=u.accountStatus!=="active";if(!await confirmAction(active?`حساب «${nameOf(u)}» فعال شود؟`:`حساب «${nameOf(u)}» غیرفعال شود؟`))return;const r=await api<any>(`/api/admin/users/${u.id}/status`,json("PATCH",{accountStatus:active?"active":"suspended",reason:active?"فعال‌سازی توسط مدیر":"غیرفعال‌سازی توسط مدیر"}));toast(r?.message||(active?`حساب «${nameOf(u)}» فعال شد`:`حساب «${nameOf(u)}» غیرفعال شد`))}else{setError("");setResetUser(u);return}load()}catch(e:any){setError([msgOf(e),...errorFields(e)].join(" · "));alertError(type==="delete"?"حذف کاربر انجام نشد":"تغییر وضعیت کاربر انجام نشد",[msgOf(e),...errorFields(e)])}};
  const totalPages=Math.max(1,pagination.totalPages||Math.ceil((pagination.total||0)/(pagination.pageSize||20)));
   return <><section className="welcome"><div><div className="eyebrow"><span/> مدیریت دسترسی</div><h1>مدیریت کاربران</h1><p>ساخت حساب، ویرایش اطلاعات، فعال‌سازی، بازنشانی رمز و حذف نرم کاربر.</p></div><button className="primary" onClick={()=>setModal(null)}><Plus size={17}/> ایجاد کاربر</button></section><section className="records"><div className="records-head"><div><h2>کاربران سامانه</h2><p>{new Intl.NumberFormat("fa-IR").format(pagination.total||0)} کاربر</p></div><label className="search"><Search size={16}/><input value={search} onChange={e=>{setPage(1);setSearch(e.target.value)}} placeholder="نام، کد ملی، موبایل یا ایمیل"/></label></div>{error&&<ErrorBox text={error}/>}<ResponsiveTable rows={rows} rowKey={u=>u.id} columns={[{label:"کاربر",render:u=><b>{u.fullName||`${u.firstName} ${u.lastName}`}</b>},{label:"کد ملی",render:u=>u.nationalCode},{label:"موبایل",render:u=>u.phone},{label:"ایمیل",render:u=>u.email||"—"},{label:"نقش",render:u=>roleLabels[u.role]||u.role},{label:"وضعیت",render:u=><span className={`status ${u.accountStatus==="active"?"green":"rose"}`}><i/>{label(u.accountStatus)}</span>},{label:"مدیریت",render:u=><div className="row-actions"><button className="icon-btn" title="ویرایش" onClick={()=>setModal(u)}><Pencil size={16}/></button><button className="icon-btn" title="تغییر وضعیت" onClick={()=>action(u,"status")}><RefreshCw size={16}/></button><button className="icon-btn" title="بازنشانی رمز" onClick={()=>action(u,"password")}><KeyRound size={16}/></button><button className="icon-btn danger-icon" title="حذف" onClick={()=>action(u,"delete")}><Trash2 size={16}/></button></div>}]} /><Pagination page={page} pages={totalPages} total={pagination.total||0} onChange={setPage}/></section>{modal!==false&&<UserForm user={modal||undefined} roles={roles} onClose={()=>setModal(false)} onSave={save}/>}{resetUser&&<PasswordResetForm user={resetUser} onClose={()=>setResetUser(null)} onSave={saveReset}/>}</>;
}
function UserForm({user,roles,onClose,onSave}:{user?:User;roles:any[];onClose:()=>void;onSave:(d:any)=>Promise<void>}){const [v,setV]=useState<any>(user||{});const [error,setError]=useState("");const [busy,setBusy]=useState(false);const set=(k:string,x:any)=>{setV((o:any)=>({...o,[k]:x}));setError("")};const submit=async(e:FormEvent)=>{e.preventDefault();setError("");setBusy(true);try{const body=clean({...v,birthDate:toGregorianDate(v.birthDate)});delete body.id;delete body.fullName;delete body.accountStatus;await onSave(body)}catch(err:any){setError([msgOf(err),...errorFields(err)].join(" · "))}finally{setBusy(false)}};return <ModalShell title={user?"ویرایش حساب کاربری":"ایجاد حساب کاربری"} onClose={onClose}><form onSubmit={submit}>{error&&<ErrorBox text={error}/>}<div className="form-grid"><Input label="نام" required value={v.firstName||""} onChange={x=>set("firstName",x)}/><Input label="نام خانوادگی" required value={v.lastName||""} onChange={x=>set("lastName",x)}/><Input label="کد ملی" required value={v.nationalCode||""} onChange={x=>set("nationalCode",x)} maxLength={10}/><Input label="شماره همراه" required value={v.phone||""} onChange={x=>set("phone",x)} maxLength={11}/><Input label="ایمیل" type="email" value={v.email||""} onChange={x=>set("email",x)}/><DateInput label="تاریخ تولد" value={v.birthDate} onChange={x=>set("birthDate",x)}/><SelectInput label="نقش کاربر" required value={v.role||""} onChange={x=>set("role",x)} options={roles.map(r=>({value:r.value,label:r.label}))}/>{!user&&<Input label="رمز عبور (حداقل ۸ نویسه)" required type="password" value={v.password||""} onChange={x=>set("password",x)} hint="کاربر با همین رمز وارد می‌شود و در اولین ورود آن را تغییر می‌دهد. رمز نباید شامل کد ملی یا شماره همراه باشد."/>}</div><div className="form-actions"><button type="button" className="secondary" onClick={onClose} disabled={busy}>انصراف</button><button className="primary" disabled={busy}>{busy?"در حال ذخیره…":"ذخیره کاربر"}</button></div></form></ModalShell>}
function PasswordResetForm({user,onClose,onSave}:{user:User;onClose:()=>void;onSave:(password:string)=>Promise<void>}){const [password,setPassword]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);const submit=async(e:FormEvent)=>{e.preventDefault();setError("");if(password.length<8){setError("رمز باید حداقل ۸ کاراکتر باشد.");return}setBusy(true);try{await onSave(password)}catch(err:any){setError([msgOf(err),...errorFields(err)].join(" · "))}finally{setBusy(false)}};return <ModalShell title={`بازنشانی رمز عبور ${user.fullName||user.firstName}`} onClose={onClose}><form onSubmit={submit}>{error&&<ErrorBox text={error}/>}<Input label="رمز موقت جدید (حداقل ۸ کاراکتر)" type="password" required value={password} onChange={value=>{setPassword(value);setError("")}}/><div className="form-actions"><button type="button" className="secondary" onClick={onClose} disabled={busy}>انصراف</button><button className="primary" disabled={busy}>{busy?"در حال ذخیره…":"ثبت رمز جدید"}</button></div></form></ModalShell>}

function TariffsWorkspace({refreshKey,toast}:{refreshKey:number;toast:(s:string)=>void}) {
  // همه تعرفه‌ها در یک فرم؛ تا وقتی کاربر در حال ویرایش است، بروزرسانی خودکار مقادیر تایپ‌شده را پاک نمی‌کند
  const [items,setItems]=useState<any[]>([]); const [draft,setDraft]=useState<Record<string,any>>({}); const [dirty,setDirty]=useState(false);
  const [error,setError]=useState(""); const [fieldErrors,setFieldErrors]=useState<Record<string,string>>({}); const [busy,setBusy]=useState(false);
  const toDraft=(list:any[])=>Object.fromEntries(list.map(t=>[t.serviceType,{orgMaxAmount:String(t.orgMaxAmount??""),amount:String(t.amount??""),expertReviewFee:String(t.expertReviewFee??""),description:t.description||"",isActive:Boolean(t.isActive)}]));
  useEffect(()=>{api<any>("/api/admin/tariffs").then(d=>{setItems(d.items||[]);if(!dirty)setDraft(toDraft(d.items||[]));setError("")}).catch(e=>setError(msgOf(e)))},[refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const setField=(type:string,key:string,value:any)=>{setDirty(true);setDraft(d=>({...d,[type]:{...d[type],[key]:value}}));setFieldErrors(f=>{const n={...f};delete n[`${type}.${key}`];return n})};
  const num=(v:any)=>Number(asciiDigits(String(v??"").replace(/[,،٬\s]/g,"")));
  const validate=()=>{const e:Record<string,string>={};for(const t of items){const v=draft[t.serviceType]||{};const label=t.serviceLabel||t.serviceType;
    (["orgMaxAmount","amount","expertReviewFee"] as const).forEach(k=>{const raw=String(v[k]??"").trim();if(raw===""){e[`${t.serviceType}.${k}`]="این فیلد الزامی است";return}const n=num(raw);if(!Number.isInteger(n)||n<0)e[`${t.serviceType}.${k}`]="مبلغ باید عدد صحیح و ۰ یا بیشتر باشد"});
    if(!e[`${t.serviceType}.amount`]&&!e[`${t.serviceType}.orgMaxAmount`]&&num(v.amount)>num(v.orgMaxAmount))e[`${t.serviceType}.amount`]=`${label}: هزینه خدمت نباید از سقف تعرفه اعلامی سازمان بیشتر باشد (ماده ۱۱)`;}
    return e};
  const saveAll=async(ev:FormEvent)=>{ev.preventDefault();setError("");const e=validate();setFieldErrors(e);
    if(Object.keys(e).length){const byType=(k:string)=>items.find(t=>k.startsWith(t.serviceType+"."))?.serviceLabel||"";alertError("تعرفه‌ها ذخیره نشد؛ موارد زیر را اصلاح کنید",Object.entries(e).map(([k,m])=>m.includes(":")?m:`${byType(k)} — ${m}`));return}
    setBusy(true);
    try{const d=await api<any>("/api/admin/tariffs",json("PUT",{items:items.map(t=>{const v=draft[t.serviceType];return{serviceType:t.serviceType,orgMaxAmount:num(v.orgMaxAmount),amount:num(v.amount),expertReviewFee:num(v.expertReviewFee),description:v.description||"",isActive:Boolean(v.isActive)}})}));
      setItems(d.items||[]);setDraft(toDraft(d.items||[]));setDirty(false);toast(d.message||"تعرفه‌ها ذخیره شد")}
    catch(err:any){const f:Record<string,string>={};(err.errors||[]).forEach((x:any)=>{if(x.field)f[x.field]=x.message});setFieldErrors(f);setError(msgOf(err));alertError(msgOf(err),errorFields(err))}
    finally{setBusy(false)}};
  const reset=()=>{setDraft(toDraft(items));setDirty(false);setFieldErrors({})};
  return <>
    <section className="welcome"><div><div className="eyebrow"><span/> تنظیم مبالغ خدمات</div><h1>تعرفه خدمات</h1><p>مبالغ به ریال است. طبق ماده ۱۱ اسناد، هزینه خدمت کارگزاری حداکثر به میزان تعرفه اعلامی سازمان است. همه مبالغ را وارد کنید و یک بار «ذخیره تعرفه‌ها» را بزنید.</p></div></section>
    {error&&<ErrorBox text={error}/>}
    <form onSubmit={saveAll} noValidate>
      <div className="tariff-grid">{items.map(t=>{const v=draft[t.serviceType]||{};const fe=(k:string)=>fieldErrors[`${t.serviceType}.${k}`];
        return <section key={t.serviceType} className="tariff-card">
          <h2>{t.serviceLabel||label(t.serviceType)}</h2>
          <Input label="تعرفه اعلامی سازمان — ریال" required inputMode="numeric" value={v.orgMaxAmount} onChange={x=>setField(t.serviceType,"orgMaxAmount",x)} error={fe("orgMaxAmount")}/>
          <Input label={`${FEE_LABEL[serviceNav(t.serviceType)]} — ریال`} required inputMode="numeric" value={v.amount} onChange={x=>setField(t.serviceType,"amount",x)} error={fe("amount")} hint="حداکثر به میزان تعرفه اعلامی سازمان (ماده ۱۱)"/>
          <Input label="هزینه بررسی اسناد نمایندگی توسط کارشناس — ریال" required inputMode="numeric" value={v.expertReviewFee} onChange={x=>setField(t.serviceType,"expertReviewFee",x)} error={fe("expertReviewFee")} hint="تبصره ماده ۱۱ — در صورت تخصیص کارشناس امور ثبتی و حقوقی (ماده ۱۲)"/>
          <Input label="توضیحات" value={v.description} onChange={x=>setField(t.serviceType,"description",x)}/>
          <SelectInput label="وضعیت تعرفه" value={String(Boolean(v.isActive))} onChange={x=>setField(t.serviceType,"isActive",x==="true")} options={[{value:"true",label:"فعال"},{value:"false",label:"غیرفعال"}]}/>
          
        </section>})}</div>
      <div className="form-actions tariff-actions">{dirty&&<span className="muted">تغییرات ذخیره نشده است</span>}<button type="button" className="secondary" disabled={!dirty||busy} onClick={reset}>انصراف از تغییرات</button><button className="primary" disabled={busy}>{busy?"در حال ذخیره…":"ذخیره تعرفه‌ها"}</button></div>
    </form>
  </>;
}

function LogsWorkspace({refreshKey}:{refreshKey:number}) {
  const [tab,setTab]=useState("events"); const [rows,setRows]=useState<any[]>([]); const [error,setError]=useState(""); const [requestId,setRequestId]=useState(""); const [operation,setOperation]=useState(""); const [success,setSuccess]=useState(""); const [page,setPage]=useState(1); const [total,setTotal]=useState(0); const pageSize=50;
  useEffect(()=>{const p=new URLSearchParams({page:String(page),pageSize:String(pageSize)});if(requestId.trim())p.set("requestId",requestId.trim());if(operation.trim())p.set(tab==="events"?"action":"operation",operation.trim());if(tab==="exchange"&&success)p.set("success",success);api<any>(`/api/logs/${tab}?${p}`).then(d=>{setRows(d.items||[]);setTotal(d.pagination?.total||0);setError("")}).catch(e=>setError(msgOf(e)))},[tab,requestId,operation,success,page,refreshKey]);
  const pages=Math.max(1,Math.ceil(total/pageSize)); const reset=(fn:(v:any)=>void,v:any)=>{setPage(1);fn(v)};
  const logColumns:ResponsiveTableColumn<any>[]=tab==="events"?[
    {label:"درخواست",render:r=>r.requestNumber||r.requestId},{label:"رویداد",render:r=>label(r.action||r.operation)},{label:"از وضعیت",render:r=>label(r.fromStatus)},{label:"به وضعیت",render:r=>label(r.toStatus)},{label:"کاربر",render:r=><>{r.actor?.fullName||r.actorId||"سامانه"}{r.actor?.role?` · ${roleLabels[r.actor.role]||r.actor.role}`:""}</>},{label:"تاریخ",render:r=>dateLabel(r.createdAt)},
  ]:[
    {label:"درخواست",render:r=>r.requestNumber||r.requestId},{label:"عملیات",render:r=>label(r.operation)},{label:"نتیجه",render:r=>r.success?"موفق":"ناموفق"},{label:"مدت (ms)",render:r=>r.durationMs},{label:"خطا",render:r=>r.errorMessage||"—"},{label:"تاریخ",render:r=>dateLabel(r.createdAt)},
  ];
  return <><section className="welcome"><div><div className="eyebrow"><span/> دسترسی برخط</div><h1>گزارش‌های سامانه</h1><p>رویدادها و تبادل اطلاعات با سازمان، با رعایت سطح دسترسی نقش شما.</p></div></section><section className="records"><div className="records-head"><div><h2>{tab==="events"?"رویدادهای درخواست":"تبادل با سازمان"}</h2><p>{new Intl.NumberFormat("fa-IR").format(total)} نتیجه</p></div><div className="record-tools"><select className="filter-select" value={tab} onChange={e=>{setTab(e.target.value);setPage(1)}}><option value="events">رویدادها</option><option value="exchange">گزارش تبادل</option></select><label className="search"><Search size={16}/><input value={requestId} onChange={e=>reset(setRequestId,e.target.value)} placeholder="جستجوی شناسه درخواست"/></label><label className="search"><Search size={16}/><input value={operation} onChange={e=>reset(setOperation,e.target.value)} placeholder={tab==="events"?"نام رویداد (مثلاً created)":"نام عملیات"}/></label>{tab==="exchange"&&<select className="filter-select" value={success} onChange={e=>reset(setSuccess,e.target.value)}><option value="">همه نتایج</option><option value="true">موفق</option><option value="false">ناموفق</option></select>}</div></div>{error?<ErrorBox text={error}/>:<ResponsiveTable rows={rows} columns={logColumns} rowKey={(r,i)=>r.id||i} emptyText="موردی پیدا نشد."/>}<Pagination page={page} pages={pages} total={total} onChange={setPage}/></section></>;
}


function ModalShell({title,children,onClose,wide}:{title:string;children:React.ReactNode;onClose:()=>void;wide?:boolean}){return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><div className={`modal ${wide?"form-modal":"user-modal"}`} role="dialog" aria-modal="true"><div className="modal-heading"><div><span className="eyebrow">سامانه ثبت رسمی</span><h2>{title}</h2></div><button className="modal-close" type="button" aria-label="بستن" onClick={onClose}><X/></button></div>{children}</div></div>}
function Input({label,required,value,onChange,type="text",placeholder,hint,maxLength,wide,step,readOnly,error,inputMode}:{label:string;required?:boolean;value:any;onChange:(s:string)=>void;type?:string;placeholder?:string;hint?:string;maxLength?:number;wide?:boolean;step?:string;readOnly?:boolean;error?:string;inputMode?:"numeric"|"text"|"decimal"}){return <label className={`form-field ${wide?"wide":""} ${error?"invalid":""}`}><span className="field-caption">{label}{required&&<span className="required"> *</span>}</span><input type={type} required={required} value={value??""} onChange={e=>onChange(e.target.value)} placeholder={placeholder} maxLength={maxLength} step={step} readOnly={readOnly} inputMode={inputMode} aria-invalid={Boolean(error)}/>{error&&<small className="field-error" role="alert">{error}</small>}{hint&&<small className="field-note">{hint}</small>}</label>}
function SelectInput({label:fieldLabel,required,value,onChange,options=[],hint,error}:{label:string;required?:boolean;value:any;onChange:(s:string)=>void;options?:any[];hint?:string;error?:string}){const safeOptions=Array.isArray(options)?options:[];return <label className={`form-field ${error?"invalid":""}`}><span className="field-caption">{fieldLabel}{required&&<span className="required"> *</span>}</span><select required={required} value={value??""} onChange={e=>onChange(e.target.value)}><option value="">انتخاب کنید</option>{safeOptions.map((o:any)=><option key={o.value||o} value={o.value||o}>{o.label||label(o)}</option>)}</select>{error&&<small className="field-error" role="alert">{error}</small>}{hint&&<small className="field-note">{hint}</small>}</label>}
function DateInput({label,required,value,onChange,hint,pastOnly,disabled,error,startYearsAgo}:{label:string;required?:boolean;value:any;onChange:(s:any)=>void;hint?:string;pastOnly?:boolean;disabled?:boolean;error?:string;startYearsAgo?:number}){
  const [open,setOpen]=useState(false);const valid=Boolean(value)&&!isNaN(new Date(value).getTime());
  const pickerValue=valid?new DateObject({date:new Date(value),calendar:persian,locale:persian_fa}):undefined;const maxDate=pastOnly?new DateObject({date:new Date(),calendar:persian,locale:persian_fa}):undefined;
  const text=pickerValue?pickerValue.format("YYYY/MM/DD"):"";
  return <div className={`form-field ${error?"invalid":""}`}><span className="field-caption">{label}{required&&<span className="required"> *</span>}</span><div className="date-field"><input readOnly required={required} disabled={disabled} value={text} placeholder="انتخاب تاریخ (شمسی)" onClick={()=>!disabled&&setOpen(true)} onKeyDown={e=>{if(!disabled&&(e.key==="Enter"||e.key===" ")){e.preventDefault();setOpen(true)}}}/><CalendarDays size={17}/></div>{error&&<small className="field-error" role="alert">{error}</small>}{hint&&<small className="field-note">{hint}</small>}
  {open&&<div className="date-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setOpen(false)}}><div className="date-modal" role="dialog" aria-label={label}><div className="date-modal-head"><b>{label}</b><button type="button" className="ghost-icon" onClick={()=>setOpen(false)} aria-label="بستن"><X size={17}/></button></div><Calendar calendar={persian} locale={persian_fa} value={pickerValue} maxDate={maxDate} currentDate={pickerValue||(startYearsAgo?new DateObject({date:new Date(new Date().getFullYear()-startYearsAgo,0,1),calendar:persian,locale:persian_fa}):undefined)} onChange={(d:any)=>{if(d){onChange(toGregorianDate(d));setOpen(false)}}}/><div className="date-modal-actions"><button type="button" className="secondary compact" onClick={()=>{onChange(toGregorianDate(new Date()));setOpen(false)}}>امروز</button>{!required&&valid&&<button type="button" className="secondary compact" onClick={()=>{onChange("");setOpen(false)}}>پاک کردن</button>}<button type="button" className="secondary compact" onClick={()=>setOpen(false)}>بستن</button></div></div></div>}</div>}
function FileInput({label,onChange,required,accept,hint}:{label:string;onChange:(f:File|null)=>void;required?:boolean;accept?:string;hint?:string}){const [name,setName]=useState("");return <label className="form-field"><span className="field-caption">{label}{required&&<span className="required"> *</span>}</span><span className="file-pick"><input type="file" required={required} accept={accept||".pdf,.jpg,.jpeg,.png,.webp"} onChange={e=>{const f=e.target.files?.[0]||null;setName(f?.name||"");onChange(f)}}/><span className="file-pick-btn">انتخاب فایل</span><span className="file-pick-name">{name||"فایلی انتخاب نشده است (PDF یا تصویر)"}</span></span>{hint&&<small className="field-note">{hint}</small>}</label>}
/** اطلاعات دریافتی از سازمان (ادعا/نقشه مرتبط، اطلاعات توصیفی) به صورت جدول برچسب‌دار؛ فیلدهای فنی نمایش داده نمی‌شوند */
const HIDDEN_INFO_KEYS = new Set(["found","external","registeredInTestVersion","principalNationalCode","accessList","mapFileId","success","id"]);
const INFO_LABELS: Record<string,string> = { trackingCode:"کد رهگیری", claimantNationalCode:"کد ملی / شناسه ملی مدعی", claimType:"نوع ادعا", registeredAt:"تاریخ ثبت", mapTrackingCode:"کد رهگیری نقشه", ownerNationalCode:"کد ملی / شناسه ملی مالک", descriptiveInfo:"جدول اطلاعات توصیفی", area:"مساحت", note:"توضیحات", description:"توضیحات" };
function InfoList({data,labels={}}:{data:any;labels?:Record<string,string>}){
  const rows:[string,any][]=[];
  const walk=(obj:any)=>{const nested:any[]=[];Object.entries(obj||{}).forEach(([k,v]:[string,any])=>{if(HIDDEN_INFO_KEYS.has(k)||v==null||v==="")return;if(typeof v==="object"&&!Array.isArray(v)&&k!=="location"){nested.push(v);return}rows.push([labels[k]||INFO_LABELS[k]||fieldLabels[k]||k,k==="location"&&v?`${v.lat}، ${v.lng}`:v])});nested.forEach(walk)}; // اول اقلام اصلی، بعد جزئیات (مثلاً مشخصات ملک)
  walk(data);
  if(!rows.length)return <p className="muted">اطلاعاتی دریافت نشده است.</p>;
  return <dl className="info-list">{rows.map(([k,v],i)=><div key={i}><dt>{k}</dt><dd>{displayValue(v)}</dd></div>)}</dl>;
}
function ErrorBox({text}:{text:string}){return <div className="error-box" role="alert" aria-live="assertive">{text}</div>}
function Loading(){return <div className="loading-box"><RefreshCw size={18} className="spin"/> در حال دریافت اطلاعات…</div>}
