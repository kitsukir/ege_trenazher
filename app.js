const errorMessage = document.getElementById('load-error');
try {
 const response = await fetch('./questions.json');
 if(!response.ok) throw new Error('HTTP '+response.status);
 const {topics, fipiQuestions, originalQuestions} = await response.json();
 if(!Array.isArray(topics) || !Array.isArray(fipiQuestions) || !Array.isArray(originalQuestions)) {
  throw new Error('Некорректная структура questions.json');
 }
  const authorMode = new URLSearchParams(location.search).get('set')==='author';
 const bank = authorMode ? originalQuestions : fipiQuestions;
 const key = authorMode ? 'ege-russian-100-v1' : 'ege-russian-fipi-v1';
 const ids=bank.map((q,i)=>q.id || 'index-'+i);
 const byId=new Map(bank.map((q,i)=>[ids[i],q]));
 function shuffle(items) {
  const result=items.slice();
  for(let i=result.length-1;i>0;i--) {
   const k=Math.floor(Math.random()*(i+1));
   [result[i],result[k]]=[result[k],result[i]];
  }
  return result;
 }
 const fresh=()=>({order:shuffle(ids),answers:Array(bank.length).fill(''),index:0,finished:false});
 let state=fresh();
 try {
  const saved=JSON.parse(localStorage.getItem(key));
  if(saved && Array.isArray(saved.answers)) {
   const oldOrder=Array.isArray(saved.order)?saved.order:ids.slice(0,saved.answers.length);
   if(oldOrder.length===saved.answers.length && new Set(oldOrder).size===oldOrder.length && oldOrder.every(id=>byId.has(id))) {
    const extra=shuffle(ids.filter(id=>!oldOrder.includes(id)));
    const order=oldOrder.concat(extra);
    const answers=saved.answers.concat(extra.map(()=>''));
    if(!saved.order && !saved.answers.some(x=>typeof x==='string' && x.trim()) && !saved.finished) {
     state=fresh();
    } else {
     state={order,answers,index:Math.max(0,Math.min(order.length-1,Number(saved.index)||0)),finished:!!saved.finished && extra.length===0};
    }
   }
  }
 } catch {}
 let questions=state.order.map(id=>byId.get(id));
 function save() {try {localStorage.setItem(key,JSON.stringify(state));} catch {}}
 save();
 function normal(value) {return value.toLowerCase().replace(/ё/g,'е').replace(/[\s,;]/g,'');}
 function isCorrect(q,value) {
  const answer=normal(value);
  return q.answer.some(raw=>{
   const expected=normal(raw);
   if (!q.ordered && /^\d+$/.test(expected) && expected.length>1) {
    return /^\d+$/.test(answer) && [...answer].sort().join('')===[...expected].sort().join('');
   }
   return answer===expected;
  });
 }
 function score(answers) {
  return questions.map((q,i)=>({q,i,value:answers[i],correct:isCorrect(q,answers[i])}));
 }
 const get=id=>document.getElementById(id);
 function el(tag,content,cls) {
  const node=document.createElement(tag);
  if(content!==undefined) node.textContent=content;
  if(cls) node.className=cls;
  return node;
 }
 function btn(label,onClick,cls) {
  const node=el('button',label,cls);
  node.type='button';
  node.onclick=onClick;
  return node;
 }
 function answered() {return state.answers.filter(x=>normal(x)).length;}
 function progress() {
  const count=answered();
  get('meter').value=count;
  get('count').textContent='Заполнено '+count+' из '+questions.length;
  const jump=get('jump').options[state.index];
  jump.textContent=(state.index+1)+(normal(state.answers[state.index])?' • ответ записан':'');
 }
 function go(next) {
  if(!questions[next]) return;
  state.index=next;
  save();
  render();
  get('answer').focus();
 }
 function render() {
  const practice=get('practice'), results=get('results');
  practice.hidden=state.finished;
  results.hidden=!state.finished;
  if(state.finished) {showResults();return;}
  const {index,answers}=state;
  const q=questions[index];
  get('paper').textContent='Задание '+(index+1)+' из '+questions.length+' · № '+q.n+' по формату ЕГЭ'+(q.id?' · ФИПИ '+q.id:'');
  get('task').textContent=q.task;
  get('body').textContent=q.body;
  get('answer').value=answers[index];
  const jump=get('jump');
  jump.replaceChildren(...questions.map((_,i)=>el('option',(i+1)+(normal(answers[i])?' • ответ записан':''))));
  jump.selectedIndex=index;
  get('prev').disabled=index===0;
  get('next').disabled=index===questions.length-1;
  progress();
 }
 function rankTopics(rows) {
  const groups=topics.map(([name,tip],i)=>({number:i+1,name,tip,total:0,wrong:0,skipped:0,misses:[]}));
  for(const row of rows) {
   const group=groups[row.q.n-1];
   group.total++;
   if(row.correct) continue;
   if(normal(row.value)) group.wrong++;
   else group.skipped++;
   group.misses.push(row);
  }
  return groups.filter(g=>g.misses.length).sort((a,b)=>
   b.wrong-a.wrong || b.wrong/b.total-a.wrong/a.total || b.skipped-a.skipped || a.number-b.number
  );
 }
 function showRanking(rows) {
  const ranking=get('ranking');
  ranking.replaceChildren();
  const groups=rankTopics(rows);
  get('ranking-empty').hidden=groups.length>0;
  get('ranking-empty').textContent='Все темы решены без ошибок и пропусков.';
  for(const group of groups) {
   const item=el('li');
   item.append(el('strong','№ '+group.number+' · '+group.name),el('p',
    'Ошибок — '+group.wrong+' из '+group.total+' · Пропущено — '+group.skipped,'meta'),el('p',group.tip));
   for(const row of group.misses) {
    const link=el('a','Задание '+(row.i+1));
    link.href='#review-'+(row.i+1);
    link.onclick=()=>{get('review-'+(row.i+1)).open=true;};
    item.append(link);
   }
   ranking.append(item);
  }
 }
 function showResults() {
  const rows=score(state.answers);
  showRanking(rows);
  const correct=rows.filter(x=>x.correct).length;
  const skipped=rows.filter(x=>!normal(x.value)).length;
  const wrong=rows.length-correct-skipped;
  get('summary').textContent=correct+' из '+rows.length;
  get('breakdown').textContent='Верно — '+correct+' · Ошибок — '+wrong+' · Пропущено — '+skipped;
  const review=get('review');
  review.replaceChildren();
  if(correct===rows.length) review.append(el('p','Все задания решены верно.'));
  for(const {q,i,value} of rows.filter(x=>!x.correct)) {
   const box=el('details');
   box.id='review-'+(i+1);
   box.append(el('summary','Задание '+(i+1)+' · № '+q.n+(normal(value)?' · Ошибка':' · Пропуск')),
    el('h3',q.task),el('p',q.body,'question-text'),
    el('p','Ваш ответ — '+(normal(value)?value:'пропущено')),
    el('p','Правильный ответ — '+q.answer.join(' или '),'good'),
    el('p',q.why,'question-text'));
   review.append(box);
  }
 }
 function init() {
  get('meter').max=questions.length;
  get('set-label').textContent='ЕГЭ · Часть 1 · '+questions.length+(authorMode?' авторских заданий':' заданий из присланных материалов ФИПИ');
  if(authorMode) {
   get('set-link').href=location.pathname;
   get('set-link').textContent='Задания ФИПИ';
  }
  get('answer').oninput=e=>{state.answers[state.index]=e.target.value;save();progress();};
  get('form').onsubmit=e=>{e.preventDefault();go(state.index+1);};
  get('prev').onclick=()=>go(state.index-1);
  get('jump').onchange=e=>go(e.target.selectedIndex);
  get('finish').onclick=()=>{
   const skipped=questions.length-answered();
   get('dialog-text').textContent=skipped?'Осталось без ответа '+skipped+' из '+questions.length+'. После завершения откроется разбор.':'Все ответы записаны. Открыть результат и разбор?';
   get('confirm').showModal();
  };
  get('confirm').onclose=()=>{
   if(get('confirm').returnValue!=='finish') return;
   state.finished=true;save();render();window.scrollTo(0,0);get('summary').focus();
  };
  get('restart').onclick=()=>{
   if(!window.confirm('Начать заново и удалить ответы этой попытки?')) return;
   state=fresh();questions=state.order.map(id=>byId.get(id));save();render();window.scrollTo(0,0);
  };
  render();
  if(!state.finished) get('answer').focus();
 }

 init();
} catch (error) {
 document.getElementById('practice').hidden=true;
 errorMessage.hidden=false;
 console.error(error);
}
