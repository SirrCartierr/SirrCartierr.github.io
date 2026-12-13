// Browser-only adapter for the local app's API. All amounts are integer sen.
const demoKey = 'duitsense.demo.v1';
function resetDemo(){
  if(confirm('Restore sample data and discard your demo edits?')){
    sessionStorage.removeItem(demoKey);
    location.reload();
  }
}
function dayAt(offset){
  const d=new Date();
  d.setDate(d.getDate()+offset);
  return new Date(d-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
function seedDemo(){
  const transactions=[1250,2400,1850,3200,1500,2700,4100,1800,1650,2200,2850,3500,2100,1900,3200].map((amount_cents,i)=>({
    id:i+1,kind:'expense',amount_cents,occurred_on:dayAt(-i),
    category:i%3===1?'Transport':'Food & drink',note:i%3===1?'Ride to campus':'Campus café'
  }));
  return {profile:{name:'Alya · Demo',email:'demo@example.com',start_date:dayAt(-14),
    payday_date:dayAt(12),protected_savings_cents:20000,savings_goal_cents:50000,
    notifications:{bill:true,limit:true,shortfall:true,unusual:true,savings:true}},
    transactions,bills:[{id:21,name:'Mobile plan',amount_cents:3500,due_date:dayAt(2),paid:false,cadence:'monthly'},
    {id:22,name:'Room rent',amount_cents:35000,due_date:dayAt(6),paid:false,cadence:'monthly'}],
    savings_activity:[],imports:[],read:[]};
}
const sumDemo=rows=>rows.reduce((s,r)=>s+r.amount_cents,0);
function snapshot(db){
  const {profile,transactions,bills,savings_activity}=db;
  const today=dayAt(0),payday=profile.payday_date,protectedAmount=profile.protected_savings_cents;
  const days=Math.max(1,1+(Date.parse(payday)-Date.parse(today))/86400000);
  const balance=135000+transactions.reduce((s,t)=>s+(t.kind==='income'?1:-1)*t.amount_cents,0);
  const commitments=sumDemo(bills.filter(b=>!b.paid&&b.due_date<=payday));
  const free=Math.max(0,balance-commitments-protectedAmount);
  const spend=date=>sumDemo(transactions.filter(t=>t.kind==='expense'&&t.occurred_on===date));
  const spent=spend(today),limit=Math.floor((free+spent)/days);
  const history=Array.from({length:30},(_,i)=>dayAt(i-30)).filter(d=>d>=profile.start_date||transactions.some(t=>t.occurred_on<=d&&t.kind==='expense')).map(spend);
  const average=Math.floor(history.reduce((a,b)=>a+b,0)/Math.max(history.length,1));
  const errors=history.slice(7).map((v,i)=>Math.abs(v-history.slice(i,i+7).reduce((a,b)=>a+b,0)/7));
  const mean=a=>a.reduce((n,x)=>n+x,0)/Math.max(1,a.length);
  const scenarios=['Careful','Normal','Excessive'].map((name,i)=>{
    const daily=average*[.8,1,1.25][i],cost=Math.floor(daily*(days-1)),end=balance-commitments-cost;
    return {name,daily_spend_cents:Math.floor(daily),projected_spend_cents:cost,end_balance_cents:end,at_risk:end<protectedAmount};
  });
  const n=history.filter(Boolean).length;
  const forecast={scenarios,history_days:n,confidence:n>=15&&history.length>=21?'High':n>=5?'Medium':'Low',
    average_daily_spend_cents:average,projected_end_balance_cents:scenarios[1].end_balance_cents,
    evaluation:{samples:errors.length,mae_cents:Math.round(mean(errors)),rmse_cents:Math.round(Math.sqrt(mean(errors.map(x=>x*x))))}};
  const alerts=[];
  function flag(kind,title,message){
    const id=JSON.stringify([kind,message,today]);
    if(profile.notifications[kind])alerts.push({kind,title,message,created_at:new Date().toISOString(),is_read:db.read.includes(id),id:alerts.length+1,key:id});
  }
  bills.filter(b=>!b.paid&&b.due_date<=dayAt(3)).forEach(b=>flag('bill','Payment reminder',b.name+' is due '+b.due_date+'.'));
  if(spent>limit)flag('limit','Daily limit exceeded','Review today’s spending.');
  if(scenarios[1].at_risk)flag('shortfall','Payday shortfall','Normal spending could use protected savings.');
  if(spent>average*2&&average)flag('unusual','Higher spending','Today’s spending is over twice your average.');
  if(protectedAmount>=profile.savings_goal_cents&&protectedAmount)flag('savings','Goal reached','Your protected savings have reached your goal.');
  return {profile,alerts,savings_activity,email_import_count:db.imports.length,finance:{...profile,today,transactions,bills,
    current_balance_cents:balance,days_until_payday:days,upcoming_commitments_cents:commitments,spendable_cents:free,
    safe_daily_limit_cents:limit,today_spent_cents:spent,forecast,daily_history:Array.from({length:14},(_,i)=>({date:dayAt(i-13),spent_cents:spend(dayAt(i-13))}))}};
}
async function request(path,{method='GET',body:b={}}={}){
  const db=JSON.parse(sessionStorage.getItem(demoKey))||seedDemo();
  const {profile:p,bills}=db,now=new Date().toISOString();
  const [route,query]=path.split('?'),id=Number(b.id||new URLSearchParams(query).get('id'));
  const cents=v=>Math.round(Number(v)*100);
  const amount=cents(b.amount);
  const record={id:Date.now(),amount_cents:amount,note:b.note||'',occurred_on:b.occurred_on||dayAt(0),created_at:now};
  if(route==='/api/session')return {user:true};
  if(route==='/api/email/parse'||route==='/api/email/import'){
    const text=b.subject+' '+b.raw_email;
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text)))).join('.');
    const duplicate=db.imports.includes(hash);
    const match=text.match(/(?:RM|MYR)\s*([\d,]+(?:\.\d{1,2})?)/i),date=text.match(/\d{4}-\d{2}-\d{2}/);
    if(route.endsWith('parse'))return {candidate:{amount:match?match[1].replaceAll(',',''):'',amount_found:!!match,
      date_found:!!date,occurred_on:date?.[0]||dayAt(0),note:b.subject||'Sample notification',duplicate,
      kind:/credited|received/i.test(text)?'income':'expense',category:'Auto',bill_options:bills.filter(x=>!x.paid)}};
    if(duplicate||!b.confirmed)throw Error('Check the notification before saving.');
    db.imports.push(hash);
  }
  if('amount' in b&&(!Number.isSafeInteger(amount)||amount<=0))throw Error('Enter a positive amount.');
  if(record.occurred_on>dayAt(0))throw Error('Choose today or an earlier date.');
  if(route==='/api/profile'){
    Object.assign(p,{name:b.name,payday_date:b.payday_date,protected_savings_cents:cents(b.protected_savings),savings_goal_cents:cents(b.savings_goal),notifications:b.notifications||p.notifications});
  }else if(route==='/api/alerts/read')db.read=snapshot(db).alerts.map(a=>a.key);
  else if(route==='/api/savings'||b.kind?.startsWith('savings_')){
    const direction=b.direction||b.kind.slice(8);
    p.protected_savings_cents+=direction==='deposit'?amount:-amount;
    db.savings_activity.unshift({...record,direction});
  }else if(route==='/api/bills'){
    if(method==='POST')bills.push({...record,name:b.name,due_date:b.due_date,cadence:b.cadence,paid:false});
    else if(method==='DELETE'){
      db.bills=bills.filter(x=>x.id!==id);
      db.transactions.forEach(t=>{if(t.source_bill_id===id)t.source_bill_id=null});
    }else{
      const bill=bills.find(x=>x.id===id);
      bill.paid=b.paid;
      db.transactions=db.transactions.filter(t=>t.source_bill_id!==id);
      if(b.paid)db.transactions.unshift({...record,amount_cents:bill.amount_cents,kind:'expense',category:'Bills',note:bill.name,source_bill_id:id});
    }
  }else if(method==='DELETE')db.transactions=db.transactions.filter(t=>t.id!==id);
  else if(method==='POST'){
    const bill=b.kind==='expense'&&bills.find(x=>x.id===Number(b.bill_id));
    if(bill){
      if(bill.amount_cents!==amount||bill.paid)throw Error('Check the bill amount and payment status.');
      bill.paid=true;
      record.source_bill_id=bill.id;
    }
    db.transactions.unshift({...record,kind:b.kind,category:b.category==='Auto'?'Other':b.category});
  }
  db.transactions.sort((a,b)=>b.occurred_on.localeCompare(a.occurred_on));
  db.bills.sort((a,b)=>a.due_date.localeCompare(b.due_date));
  const result=snapshot(db);
  if(p.protected_savings_cents<0||((route==='/api/profile'||route==='/api/savings'||b.kind==='savings_deposit')&&p.protected_savings_cents>result.finance.current_balance_cents))throw Error('Savings must fit within your balance.');
  sessionStorage.setItem(demoKey,JSON.stringify(db));
  return result;
}
