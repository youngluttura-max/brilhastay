export const STORE_KEY = 'brilhastay-store-v2';
export const LEGACY_KEY = 'cris-limpezas-v1';
export const RATE_KEY = 'brilhastay-rates-v1';
export const DEFAULT_RATES = Object.freeze({ flat: 5000, suite: 4000 });
export const DEFAULT_CATEGORIES = Object.freeze([
  'Transporte','Alimentação','Produtos de limpeza','Equipamentos','Uniformes',
  'Manutenção','Telefone e internet','Impostos e taxas','Outros'
]);
export const uid = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : 'bs-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
export const toCents = value => Math.max(0, Math.round((Number(value) || 0) * 100));
export const fromCents = cents => (Math.round(Number(cents) || 0) / 100);
export const serviceGross = service => Number.isInteger(service.priceCents) ? service.priceCents : toCents(service.price);
export const serviceShare = service => service.split ? Math.round(serviceGross(service) / 2) : serviceGross(service);
export const serviceBalance = service => Math.max(0, serviceGross(service) - Math.min(serviceGross(service), Number(service.payment?.paidCents) || 0));
export function paymentStatus(service, today = isoToday()) {
  if (service.payment?.status === 'unreported') return 'unreported';
  const balance = serviceBalance(service);
  if (balance === 0) return 'paid';
  if (service.payment?.dueDate && service.payment.dueDate < today) return 'overdue';
  if ((service.payment?.paidCents || 0) > 0) return 'partial';
  return 'pending';
}
export function isoToday(date = new Date()) {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0,10);
}
export function normalizeService(s, rates = DEFAULT_RATES, old = false) {
  if (!s || typeof s !== 'object' || typeof s.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.date) || !String(s.unit || '').trim() || !String(s.owner || '').trim()) return null;
  const kind = s.type === 'Suíte' || s.type === 'Suite' ? 'Suíte' : 'Flat';
  const gross = Number.isInteger(s.priceCents) ? Math.max(0,s.priceCents) : toCents(s.price ?? fromCents(kind === 'Flat' ? rates.flat : rates.suite));
  const payment = s.payment && typeof s.payment === 'object' ? s.payment : {status:old?'unreported':'pending',paidCents:0,dueDate:'',history:[]};
  const history = Array.isArray(payment.history) ? payment.history.filter(x=>x&&Number.isInteger(x.amountCents)&&x.amountCents>0&&typeof x.date==='string') : [];
  return {...s,id:String(s.id||uid()),date:s.date,unit:String(s.unit).trim().toLocaleUpperCase('pt-BR').slice(0,16),owner:String(s.owner).trim().slice(0,100),type:kind,price:fromCents(gross),priceCents:gross,split:!!s.split,partner:String(s.partner||'').slice(0,100),payment:{status:payment.status==='unreported'?'unreported':'pending',paidCents:Math.min(gross,Math.max(0,Math.round(Number(payment.paidCents)||0))),dueDate:/^\d{4}-\d{2}-\d{2}$/.test(payment.dueDate||'')?payment.dueDate:'',history}};
}
export function migrateLegacy(rawEntries, rates = DEFAULT_RATES) {
  const rows=Array.isArray(rawEntries)?rawEntries:[];
  const ids=new Set();
  return rows.map(x=>normalizeService(x,rates,true)).filter(Boolean).map(x=>{let id=x.id;while(ids.has(id))id=uid();ids.add(id);return {...x,id}});
}
export function emptyStore() {
  return {version:3,updatedAt:new Date().toISOString(),entries:[],expenses:[],categories:DEFAULT_CATEGORIES.map(name=>({id:'cat-'+slug(name),name,builtIn:true,archived:false})),owners:{},apartmentTypes:{},settings:{quickFill:{},pixName:'',pixType:'',pixKey:'',greeting:'Olá, {nome}! Tudo bem? ✨',thanks:'Obrigada pela preferência!\\n\\nBrilhaCris – Limpeza de Airbnb'},recurrences:[]};
}
export function slug(s){return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
export function validStore(value) {
  return !!value && typeof value==='object' && [2,3].includes(value.version) && Array.isArray(value.entries) && Array.isArray(value.expenses) && Array.isArray(value.categories) && value.owners && typeof value.owners==='object' && value.settings && Array.isArray(value.recurrences);
}
export function migrateStore(value) {
  if(!validStore(value)) throw new Error('Dados BrilhaCris inválidos.');
  const map=value.apartmentTypes&&typeof value.apartmentTypes==='object'&&!Array.isArray(value.apartmentTypes)?value.apartmentTypes:{};
  const apartmentTypes={};for(const [rawKey,type] of Object.entries(map)){const [owner,unit,...rest]=String(rawKey).split('|');if(rest.length||!owner||!unit)continue;const key=owner.trim().toLocaleLowerCase('pt-BR')+'|'+unit.trim().replace(/\s+/g,'').toLocaleUpperCase('pt-BR').slice(0,16);if(key&&(type==='Flat'||type==='Suíte'))apartmentTypes[key]=type}
  return {...value,version:3,apartmentTypes,settings:{...value.settings,quickFill:value.settings.quickFill&&typeof value.settings.quickFill==='object'?value.settings.quickFill:{}}};
}
export function addPayment(service, payment) {
  const amount=Math.min(serviceBalance(service),Math.max(0,Math.round(Number(payment.amountCents)||0)));
  if(!amount) return service;
  const history=Array.isArray(service.payment?.history)?service.payment.history:[];
  return {...service,payment:{...(service.payment||{}),status:'pending',paidCents:Math.min(serviceGross(service),(service.payment?.paidCents||0)+amount),history:[...history,{id:payment.id||uid(),amountCents:amount,date:payment.date,method:payment.method||'Outros',notes:String(payment.notes||'').slice(0,500)}]}};
}
export function expenseCents(expense){return Number.isInteger(expense.amountCents)?Math.max(0,expense.amountCents):toCents(expense.amount)}
export function within(date, range){return !!date && date>=range.start && date<=range.end}
export function summarize(entries, expenses, range, today=isoToday()) {
  const services=entries.filter(x=>within(x.date,range));
  const ex=expenses.filter(x=>within(x.date,range));
  const billed=services.reduce((n,x)=>n+serviceGross(x),0);
  const individual=services.reduce((n,x)=>n+serviceShare(x),0);
  const paidHistory=entries.flatMap(x=>(x.payment?.history||[]).filter(p=>within(p.date,range)).map(p=>({service:x,movement:p})));
  const receivedGross=paidHistory.reduce((n,x)=>n+Math.max(0,Number(x.movement.amountCents)||0),0);
  const received=paidHistory.reduce((n,x)=>n+(serviceGross(x.service)?Math.round(serviceShare(x.service)*(Number(x.movement.amountCents)||0)/serviceGross(x.service)):0),0);
  const pending=services.filter(x=>paymentStatus(x,today)!=='unreported').reduce((n,x)=>n+Math.round(serviceShare(x)*serviceBalance(x)/Math.max(1,serviceGross(x))),0);
  const expensesTotal=ex.reduce((n,x)=>n+expenseCents(x),0);
  const expensesPaid=expenses.filter(x=>within(x.date,range)&&x.paid!==false).reduce((n,x)=>n+expenseCents(x),0);
  const late=services.filter(x=>paymentStatus(x,today)==='overdue').reduce((n,x)=>n+serviceBalance(x),0);
  const profit=individual-expensesTotal;
  return {billed,individual,collaborators:billed-individual,received,pending,receivedGross,expenses:expensesTotal,expensesPaid,profit,cashNet:received-expensesPaid,margin:individual?profit*100/individual:null,services:services.length,late,serviceRows:services,expenseRows:ex};
}
export function periodRange(period,customStart='',customEnd='',now=new Date()) {
  const today=isoToday(now),d=new Date(today+'T12:00:00'),day=d.getDay(),monday=new Date(d);monday.setDate(d.getDate()-((day+6)%7));
  const date=x=>isoToday(x);
  if(period==='today')return {start:today,end:today};
  if(period==='week')return {start:date(monday),end:today};
  if(period==='month'){const s=today.slice(0,8)+'01';return {start:s,end:today}}
  if(period==='previous'){const first=new Date(d.getFullYear(),d.getMonth()-1,1);return {start:date(first),end:date(new Date(d.getFullYear(),d.getMonth(),0))}}
  if(period==='year')return {start:d.getFullYear()+'-01-01',end:today};
  return {start:/^\d{4}-\d{2}-\d{2}$/.test(customStart)?customStart:today,end:/^\d{4}-\d{2}-\d{2}$/.test(customEnd)?customEnd:today};
}
export function recurringDates(start,frequency,end) {
  const result=[];if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||frequency==='none')return result;
  const anchor=new Date(start+'T12:00:00'),limit=new Date(end+'T12:00:00');
  for(let i=1;i<=200;i++){let d=new Date(anchor);if(frequency==='weekly')d.setDate(anchor.getDate()+7*i);else if(frequency==='biweekly')d.setDate(anchor.getDate()+14*i);else if(frequency==='monthly'){const day=anchor.getDate();d.setDate(1);d.setMonth(anchor.getMonth()+i);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()))}else break;if(d>limit)break;result.push(isoToday(d))}
  return result;
}
export function ensureRecurring(store,now=new Date()) {
  const end=new Date(now);end.setDate(end.getDate()+180);const until=isoToday(end);
  const existing=new Set(store.expenses.filter(x=>x.recurrenceId).map(x=>x.recurrenceId+'|'+x.date));
  for(const r of store.recurrences.filter(x=>x.active)){
    recurringDates(r.startDate,r.frequency,until).forEach(date=>{const key=r.id+'|'+date;if(existing.has(key)||date<=r.startDate)return;store.expenses.push({id:'rec-'+slug(r.id+'-'+date),recurrenceId:r.id,description:r.description,amountCents:r.amountCents,categoryId:r.categoryId,date,notes:r.notes||'',method:r.method||'',paid:false,planned:true});existing.add(key)});
  }
  return store;
}
export function makeBackup(store){return JSON.stringify({format:'brilhastay-backup',version:2,exportedAt:new Date().toISOString(),data:store},null,2)}
export function parseBackup(raw) {
  let parsed;try{parsed=JSON.parse(raw)}catch{throw new Error('O arquivo não contém JSON válido.')}
  if(parsed?.format!=='brilhastay-backup'||!validStore(parsed.data))throw new Error('Este arquivo não é um backup BrilhaCris compatível.');
  const copy=migrateStore(JSON.parse(JSON.stringify(parsed.data)));
  copy.entries=copy.entries.map(x=>normalizeService(x)).filter(Boolean);
  copy.expenses=copy.expenses.filter(x=>x&&/^\d{4}-\d{2}-\d{2}$/.test(x.date||'')&&String(x.description||'').trim()&&expenseCents(x)>=0).map(x=>({...x,id:String(x.id||uid()),amountCents:expenseCents(x)}));
  copy.updatedAt=new Date().toISOString();
  return copy;
}

