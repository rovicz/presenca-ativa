export type Status='PRESENT'|'ABSENT'|'CERTIFICATE';
export type Subject={id:string;name:string;total:number;limit:number;certificateCounts:boolean;color:string;slots:Slot[]};
export type Slot={id:string;day:number;start:string;end:string;hours:number;room:string};
export type Session={id:string;subjectId:string;date:string;start:string;end:string;hours:number;room:string;cancelled?:boolean;status?:Status;history?:Status[]};
export type Semester={name:string;start:string;end:string};
export type Data={semester:Semester;subjects:Subject[];sessions:Session[];threshold:number;reminders:boolean};
export function localDate(d=new Date()){return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
export function ended(s:Session,now=new Date()){return new Date(`${s.date}T${s.end}:00`)<=now}
export function metrics(subject:Subject,sessions:Session[],threshold=25,now=new Date()){
 const eligible=sessions.filter(s=>s.subjectId===subject.id&&!s.cancelled&&ended(s,now)&&s.status);
 const counted=eligible.filter(s=>s.status!=='CERTIFICATE'||subject.certificateCounts);
 const hours=counted.reduce((a,s)=>a+s.hours,0);const absent=counted.filter(s=>s.status!=='PRESENT').reduce((a,s)=>a+s.hours,0);const remaining=subject.limit-absent;
 return {hours,absent,remaining,frequency:hours?100*(hours-absent)/hours:null,risk:remaining<0?'Ultrapassado':remaining===0?'Esgotado':remaining/subject.limit*100<=threshold?'AtenÃ§Ã£o':'Em dia'};
}
export functi¶»§q«^