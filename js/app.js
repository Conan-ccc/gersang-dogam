import {drop,enhance,damage,craft,sale,monsterElement,effectiveElement,
  cleanInventory,dismantleIndex,skillIndex,lowElementWarning} from './calc.js'

const main=document.querySelector('main'), nav=document.querySelector('nav')
document.querySelector('.skip').onclick=e=>{
  e.preventDefault()
  main.focus()
  main.scrollIntoView()
}
let focusDetail=false
function focusHeading() {
  const heading=main.querySelector('article h2')
  if(heading) {
    heading.tabIndex=-1
    heading.focus()
    heading.scrollIntoView({block:'nearest'})
  }
}
function el(tag,...children) {
  const [name,cls]=tag.split('.'), node=document.createElement(name)
  if(cls) node.className=cls
  for(const c of children) {
    if(c instanceof Node) node.append(c)
    else {
      const span=document.createElement('span')
      span.textContent=c ?? '-'
      node.append(span)
    }
  }
  return node
}
function link(hash,...parts) {
  const a=el('a',...parts)
  a.href='#'+hash
  return a
}
function button(text,fn) {
  const b=el('button',text)
  b.onclick=fn
  return b
}
function field(label,input) {return el('label',label,input)}
function input(type,value,fn) {
  const x=el('input')
  x.type=type
  x.value=value
  x.oninput=fn
  return x
}
function num(value,fn,max=1e12,min=0,step=1) {
  const x=Object.assign(input('number',value,fn),{min,max,step})
  x.onchange=x.onblur=()=>{
    if(x.value!=='' || !x.optional) x.value=val(x)
  }
  return x
}
function val(x) {
  const v=Math.min(+x.max,Math.max(+x.min,+x.value))
  return x.step==='1'?Math.floor(v):v
}
function select(entries,fn,value) {
  const s=el('select')
  for(const option of entries) {
    const [id,name]=Array.isArray(option)?option:[option,option]
    s.add(new Option(name,id))
  }
  if(value!=null) s.value=value
  s.onchange=fn
  return s
}
const fmt=(n,d=3)=>n==null?'-':n.toLocaleString('ko-KR',{maximumFractionDigits:d})
const pct=n=>n==null?'-':fmt(n,5)+'%'
const grid=(...children)=>el('div.grid',...children)
const title=t=>el('h3',t)
function table(headers,rows) {
  if(!rows.length) return el('p','자료 없음')
  const tr=(tag,row)=>el('tr',...row.map(c=>el(tag,c)))
  const wrap=el('div.scroll',el('table',el('thead',tr('th',headers.split('|'))),
    el('tbody',...rows.map(r=>tr('td',r)))))
  wrap.tabIndex=0
  wrap.setAttribute('role','region')
  wrap.setAttribute('aria-label',headers.split('|').join(', ')+' 표')
  return wrap
}
const initials='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const norm=s=>s.toLowerCase().replace(/\s/g,'')
function index(s) {
  return norm(s+' '+s.replace(/[가-힣]/g,c=>initials[Math.floor((c.charCodeAt(0)-44032)/588)]))
}
const tabs={monster:'몬스터',item:'아이템',craft:'제작',enhance:'강화',damage:'딜 계산',skill:'스킬·주술'}
const files=['monsters','items','recipes','dismantle','skills','spells','enhance']
let monsters,items,recipes,dismantle,skills,spells,gear,byCode
const name=c=>byCode.get(c)?.name ?? '품목 '+c
const item=c=>link('item/'+c,name(c))
const recipeLink=r=>link('craft/'+r.id,name(r.out)+' · '+r.kind+' / '+r.station)
const locationName=m=>m.place.includes(m.region)?m.place:[m.region,m.place].filter(Boolean).join(' / ')
const affinity=m=>monsterElement(m)+(m.elv?' '+fmt(m.elv):'')
const describe=m=>[m.name,locationName(m),affinity(m)].join(' · ')
const shortValue=n=>n>0&&n<.005?'0.01 미만':fmt(n,2)
function chanceText(n,rate) {
  if(n==null) return '-'
  // Finite trials can round to 100 even before formatting.
  if(rate<100000 && n>=99.995) return '99.99% 이상'
  return n>0&&n<.005?'0.01% 미만':fmt(n,2)+'%'
}
const elements=['무속성','물','불','바람','뇌전','땅']
const stats=['공격력','힘','민첩','생명','지력','레벨','고정']
const state={}
function catalog(tab,id) {
  const mon=tab==='monster', goods=tab==='item', production=tab==='craft'
  const data=mon?monsters:goods?items:production?recipes:skills
  const memory=state[tab]??={}
  const key=x=>String(x.id??x.code??x.idx)
  const label=x=>production?name(x.out):x.name
  const note=x=>mon?[locationName(x),x.boss?'보스':''].filter(Boolean).join(' · '):
    goods?[x.cat,x.sub,x.code].filter(Boolean).join(' · '):production?x.kind+' · '+x.station:x.who.join(', ')
  const q=input('search',memory.q||'',()=>{memory.q=q.value;refresh()})
  q.placeholder=mon?'이름 또는 초성':goods?'이름, 초성, 분류':production?'결과물 이름 또는 초성':'용병 또는 스킬 이름'
  const list=el('div.list'), filters=grid(), count=el('strong')
  const panel=el('aside',field(tabs[tab]+' 검색',q),filters,el('div.count',count,
    button('검색 초기화',()=>{state[tab]={};render()})),list)
  const detail=el('article')
  const selected=data.find(x=>key(x)===id) || (production?data.find(x=>String(x.out)===id):null)
  if(id&&!selected) main.append(el('p','해당 코드의 자료가 없어. 목록에서 다시 선택해 줘.'))
  main.append(el('div.'+(selected?'split selected':'split'),panel,detail))
  if(mon) {
    const choices=k=>[...new Set(data.map(m=>m[k]))].filter(Boolean).sort((a,b)=>a.localeCompare(b,'ko'))
    for(const [k,t,opts] of [['nation','국가',choices('nation')],['region','지역',choices('region')],
      ['el','속성',[...elements,'종류 미확인']],['boss','구분',['보스','일반']],
      ['sort','정렬',['이름','체력','경험치','속성값 높은 순','타격 저항','마법 저항']]]) {
      const s=select(k==='sort'?opts.map(o=>[o,'정렬: '+o]):[['',t+' 전체'],...opts],()=>{memory[k]=s.value;refresh()},memory[k])
      s.setAttribute('aria-label',t)
      filters.append(s)
    }
  }
  function show(x) {
    detail.replaceChildren(link(tab,'‹ 검색 결과'),el('p',note(x)+(mon?' · '+x.code:'')),el('h2',label(x)))
    if(mon) monsterView(detail,x)
    else if(goods) itemView(detail,x)
    else if(production) craftView(detail,x)
    else skillView(detail,x)
  }
  function refresh() {
    const term=norm(q.value)
    const results=data.filter(x=>x.search.includes(term)&&(!mon||
      ['nation','region','el','boss'].every(k=>!memory[k]||memory[k]===(k==='boss'?x.boss?'보스':'일반':k==='el'?monsterElement(x):x[k]))))
    if(mon) {
      const score={체력:m=>m.hp,경험치:m=>m.exp,'속성값 높은 순':m=>m.elv,
        '타격 저항':m=>m.res[0],'마법 저항':m=>m.res[1]}[memory.sort]
      results.sort((a,b)=>score?(score(b)??-1)-(score(a)??-1):a.name.localeCompare(b.name,'ko'))
    }
    count.textContent=fmt(results.length)+'건'
    list.replaceChildren()
    list.scrollTop=0
    let offset=0
    function more() {
      const entries=results.slice(offset,offset+40)
      for(const x of entries) {
        const a=link(tab+'/'+key(x),el('b',label(x)),el('small',note(x)))
        a.onclick=e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey) return
          if(a.hash===location.hash) focusHeading()
          else focusDetail=true
        }
        if(mon) a.append(el('small','체력 '+fmt(x.hp)+' · 저항(타격/마법) '+x.res.map(n=>fmt(n)).join('/')),el('strong.affinity',affinity(x)))
        if(x===(selected||results[0])) a.setAttribute('aria-current','true')
        list.append(a)
      }
      const next=offset
      offset+=entries.length
      if(offset<results.length) list.append(button('40개 더 보기',e=>{e.currentTarget.remove();more();list.children[next]?.focus()}))
    }
    more()
    if(!results.length) list.append(el('p','검색 조건을 바꿔 봐.'))
    if(!selected && results.length) show(results[0])
    if(!selected && !results.length) detail.replaceChildren()
  }
  if(selected) show(selected)
  refresh()
}
function monsterView(box,m) {
  const mode=select(['솔로','파티'],update), kills=num(1000,update), out=el('div')
  box.append(grid(...Object.entries({'체력':fmt(m.hp),'경험치':fmt(m.exp),'마력':fmt(m.mp),
    '공격력':m.atk.map(n=>fmt(n)).join(' ~ '),'방어력':fmt(m.def),'레벨':fmt(m.level),
    '타격 저항':fmt(m.res[0]),'마법 저항':fmt(m.res[1]),'속성':monsterElement(m),'속성값':m.elv?fmt(m.elv):'-'})
    .map(([k,v])=>el('div.stat',el('small',k),el('b',v)))),
    title('드랍 아이템'),grid(field('사냥 방식',mode),field('사냥 마릿수',kills)),out,link('damage/'+m.code,'이 몬스터로 딜 계산'))
  function update() {
    out.replaceChildren(table('아이템|드랍률|기대 개수|1개 이상',m.drops.filter(d=>!mode.selectedIndex||!d[2]).map(([c,r,solo])=>{
      const [avg,chance]=drop(r,val(kills))
      return [el('div',item(c),solo?' (솔로)':''),pct(r==null?null:r/1000),shortValue(avg),chanceText(chance,r)]
    })))
  }
  update()
}
function itemView(box,x) {
  const variants=dismantle.get(x.name)??[]
  const duplicate=variants.length && items.some(i=>i.name===x.name&&i.code!==x.code)
  const sources=monsters.flatMap(m=>m.drops.filter(d=>d[0]===x.code).map(([,r,s])=>[m,r,s])).sort((a,b)=>b[1]-a[1])
  box.append(el('p',x.desc),title('드랍 몬스터'),table('몬스터|드랍률|구분',sources.map(([m,r,s])=>
    [link('monster/'+m.code,describe(m)),pct(r==null?null:r/1000),s?'솔로':'공통'])),
    title('제작 및 획득'),el('p',x.make||'-'),el('p',x.path||'-'),
    ...recipes.filter(r=>r.out===x.code).map(r=>el('p',recipeLink(r))),
    title('분해 결과'),...(duplicate?[el('p','같은 이름의 아이템이 여러 개라 분해 결과를 함께 표시해.')]:[]),
    table('등급|주술|아이템|수량|확률',variants.map(d=>[d.grade,d.spell,
      ...[([c])=>item(c),([,n])=>fmt(n),([,,p])=>pct(p)].map(column=>
        el('div.outputs',...d.out.map(row=>el('div',column(row)))))])),
    title('재료로 쓰이는 제작법'),table('결과물|필요 수량',recipes.flatMap(r=>r.mats.filter(d=>d[0]===x.code).map(([,n,p])=>[recipeLink(r),fmt(n)+(p?' (+'+p+'강)':'')]))))
}

function evolution(r) {
  if(r.kind!=='진화') return ''
  return ' · 성공률 '+pct(r.rate)+(r.rate!=null&&r.rate<100?' · 1회 시도 기준':'')
}
function craftView(box,r) {
  const qty=num(1,draw,1e8,1), price=num('',draw), tax=num(0,draw,100,0,'any')
  price.optional=true
  const tree=el('div'), totals=el('div'), result=el('div.result'), warning=el('p')
  const choices={}, storage='dogam.inventory'
  let inventory={}
  try {inventory=cleanInventory(JSON.parse(localStorage.getItem(storage)))} catch {warning.textContent='저장 자료를 열 수 없어.'}
  function save() {
    try {localStorage.setItem(storage,JSON.stringify(inventory))}
    catch {warning.textContent='이 환경에서는 저장할 수 없어.'}
  }
  box.append(item(r.out),el('p','회당 '+fmt(r.yield)+'개 · 수수료 '+fmt(r.fee)+' · 작업량 '+fmt(r.work),
    r.tools.length?' · '+r.tools.join(', '):'',r.req?' · 요구 레벨 '+fmt(r.req.level):'',evolution(r)),
    ...recipes.filter(x=>x.out===r.out&&x!==r).map(x=>el('p',recipeLink(x))),
    grid(field('필요 수량',qty),field('개당 판매가',price),field('판매 수수료율 (%)',tax)),
    result,title('재료 트리'),tree,title('전체 재료 합계'),totals,
    button('전체 단가·보유량 초기화',()=>{inventory={};save();draw()}),warning)
  function draw() {
    const plan=craft(r,val(qty),recipes,choices,inventory)
    const [unit,profit]=sale(plan.total,plan.produced,val(price),val(tax))
    const partial=plan.missing||plan.unknown||plan.enhancement
    result.replaceChildren(el('b',fmt(plan.produced/r.yield)+'회 · '+fmt(plan.produced)+'개 생산'),
      el('h2',(partial?'부분 합계 ':'총비용 ')+fmt(plan.total)+'냥'),
      el('strong', [plan.missing?'단가 없는 재료 '+plan.missing+'개':'',plan.unknown?'미상 수수료 제외':'',plan.enhancement?'직접 제작 후 강화 비용 제외':''].filter(Boolean).join(' · ')),
      el('p','확인된 수수료 '+(plan.unknown&&!plan.fees?'-':fmt(plan.fees))+' · 개당 '+fmt(unit,2)+'냥'),
      el('b',(partial?'누락 비용 차감 전 손익 ':'전량 판매 손익 ')+(!price.value?'-':fmt(profit,2)+'냥')))
    tree.replaceChildren(...plan.tree.map(t=>{
      const line=el('div.branch',item(t.code),(t.plus?' +'+t.plus+'강':'')+' × '+fmt(t.amount),t.cycle?' (순환 · 구매)':'')
      line.style.paddingLeft=Math.min(t.depth,5)*12+'px'
      if(t.options.length) {
        const s=select([['','구매'],...t.options.map(o=>[o.id,'직접 제작 · '+o.kind+' '+o.station])],
          ()=>{choices[t.id]=s.value;draw()},choices[t.id])
        s.setAttribute('aria-label',name(t.code)+' 조달 방식')
        line.append(s)
        if(t.sub) line.append(el('small',fmt(Math.ceil(t.shortage/t.sub.yield))+'회'+evolution(t.sub)))
      }
      return line
    }))
    function editor(row,k) {
      const x=num(inventory[row.key]?.[k]??'',()=>{
        (inventory[row.key]??={})[k]=x.value===''?'':val(x)
        save()
        const scroll=totals.firstChild.scrollLeft
        draw()
        totals.firstChild.scrollLeft=scroll
        const replacement=document.getElementById(x.id)
        if(replacement) {
          replacement.replaceWith(x)
          x.focus({preventScroll:true})
        }
      })
      x.optional=true
      x.id=k+row.key
      x.setAttribute('aria-label',name(row.code)+(k==='stock'?' 보유량':' 단가'))
      return x
    }
    totals.replaceChildren(table('재료|필요|보유|구매|단가|구매비',plan.rows.map(row=>[
      el('div',item(row.code),row.plus?' +'+row.plus+'강':''),fmt(row.need),editor(row,'stock'),fmt(row.buy),
      editor(row,'price'),row.buy&&(row.price==null||row.price==='')?'-':fmt(row.buy*(row.price||0))])))
  }
  draw()
}

function enhanceView() {
  const group=select(gear.groups.map((g,i)=>[i,g.name]),reset)
  const start=select([],changeEnd), end=select([],draw)
  const score=num(0,draw), k=num(0,draw,10), cost=num(0,draw), aid=num(0,draw)
  const result=el('div.result'), rows=el('div')
  main.append(el('article',el('h2','강화 계산기'),field('부위',group),
    grid(...[start,end,score,k,cost,aid].map((x,i)=>field(['현재 강화','목표 강화','현재 천장 점수','보조제 (0~10개)','회당 비용','보조제 단가'][i],x))),result,rows))
  function rates(){return gear.groups[group.value].rates}
  function reset(){
    start.replaceChildren(...rates().map((_,i)=>new Option(i+'강',i)))
    end.replaceChildren()
    changeEnd()
  }
  function changeEnd(){
    const prev=+end.value
    end.replaceChildren(...rates().map((_,i)=>new Option(i+1+'강',i+1)).slice(+start.value))
    end.value=prev>+start.value?prev:rates().length
    draw()
  }
  function draw(){
    const list=enhance(rates(),gear.pity,+start.value,+end.value,val(score),val(k),val(cost),val(aid))
    const sum=key=>list.reduce((s,r)=>s+r[key],0)
    result.replaceChildren(el('h2','평균 '+sum('mean').toFixed(1)+'회'), '최대 '+sum('max')+'회 · 평균 비용 '+fmt(sum('cost'),1)+'냥')
    rows.replaceChildren(table('목표|성공률|최대 횟수|평균 횟수|평균 비용',list.map(x=>[x.level+'강',pct(100*x.p),x.max,fmt(x.mean,2),fmt(x.cost,1)])))
  }
  reset()
}

function skillView(box,x) {
  box.append(el('p',x.formula.join('\n')||'-'),title('계수'),el('p',x.coef?stats.map((s,i)=>s+' '+fmt(x.coef[i])).join(' · '):'-'),
    title('효과'),el('p',x.effect.join('\n')||'-'),title('정보'),el('p',x.info.join(' · ')||'-'),link('damage//'+x.idx,'딜 계산기에서 열기'))
}
function spellView(){
  const luck=select(Object.entries(spells.luck),draw), rows=el('div')
  function draw(){
    rows.replaceChildren(table('비법|대성공|성공|실패',spells.books.map(b=>[b.name,...b.rates[luck.value].map(pct)])))
  }
  main.append(el('article',el('h2','주술 비법 확률'),field('운세',luck),rows))
  draw()
}

function damageView(id,idx) {
  const skill=select(skills.map(s=>[s.idx,s.name+' · '+s.who.join(', ')]),load,skillIndex(idx,skills.length))
  const target=select(monsters.map(m=>[m.code,describe(m)]),draw,monsters.some(m=>m.code===id)?id:monsters[0].code)
  function filterSelect(list,control,describe) {
    const search=input('search','',()=>{
      const old=control.value
      const matches=list.filter(x=>x.search.includes(norm(search.value)))
      if(!matches.length) {
        search.setCustomValidity('일치하는 결과가 없어.')
        search.reportValidity()
        return
      }
      search.setCustomValidity('')
      control.replaceChildren(...matches.map(x=>new Option(describe(x),x.idx??x.code)))
      if(matches.some(x=>String(x.idx??x.code)===old)) control.value=old
      else control.onchange()
    })
    search.placeholder='이름 또는 초성'
    return search
  }
  const type=select(['타격','마법'],draw), info=el('p'), formula=el('p'), result=el('div.result')
  const manual=select(['종류 미확인',...elements],draw)
  const choose=field('상대 속성 종류가 미확인이야. 직접 선택해 줘.',manual)
  let previous
  const coef=stats.map(()=>Object.assign(num('',draw,1e9,-1e9,'any'),{optional:true}))
  const specs=['A','B'].map(letter=>{
    const values=[1000,0,0,0,0,1,0,0,0,70].map(n=>num(n,draw,1e12,0,'any'))
    const element=select(elements,draw)
    const labels=[...stats.slice(0,6),'저항 감소','내 속성값','스킬 데미지 증가 (%)','마법 명중률']
    const decrease=num(0,draw,1e12,0,'any')
    return {values,element,decrease,box:el('section',title('스펙 '+letter),
      grid(...values.map((v,i)=>field(labels[i],v)),field('내 속성',element),field('속성값 감소',decrease)))}
  })
  main.append(el('article.damage',el('h2','딜 계산기'),grid(el('div',field('용병·스킬 검색',filterSelect(skills,skill,s=>s.name+' · '+s.who.join(', '))),field('용병 스킬',skill)),
    el('div',field('몬스터 검색',filterSelect(monsters,target,describe)),field('상대 몬스터',target))),field('저항 종류',type),info,
    choose,title('스킬 계수'),formula,grid(...coef.map((x,i)=>field(stats[i],x))),result,
    el('div.pair',...specs.map(s=>s.box)),el('p','속성 배율은 유저 계산기 식을 적용한 참고값이야. 명중률 보정 스킬은 명중률을 70으로 나눠 적용해.')))
  function load(){
    const s=skills[skill.value]
    coef.forEach((x,i)=>x.value=s.coef?.[i]??'')
    formula.textContent=s.formula.join(' · ')+(s.coef?'':' · 자동 계수 없음. 직접 입력해 줘.')
    for(const spec of specs) spec.values[9].disabled=!s.acc
    draw()
  }
  function draw(){
    const s=skills[skill.value], m=monsters.find(m=>m.code===target.value)
    if(previous!==m.code) {
      previous=m.code
      manual.selectedIndex=0
    }
    const kind=monsterElement(m)
    choose.hidden=kind!=='종류 미확인'
    const enemy=choose.hidden?kind:manual.value
    info.textContent='체력 '+fmt(m.hp)+' · 타격 저항 '+fmt(m.res[0])+' · 마법 저항 '+fmt(m.res[1])+
      ' · 상대 속성 '+enemy+' · 상대 속성값 '+fmt(m.elv)
    const warnings=[]
    const ds=specs.map(({values,element,decrease})=>{
      const v=values.map(val)
      warnings.push(lowElementWarning(element.value,v[7],enemy,effectiveElement(m.elv,val(decrease))))
      if(coef.every(x=>x.value==='')) return null
      return damage(coef.map(val),v.slice(0,6),m.res[type.selectedIndex],v[6],
        element.value,v[7],enemy,m.elv,v[8],s.acc?v[9]:null,val(decrease))
    })
    result.replaceChildren(grid(...ds.map((d,i)=>el('div',el('small',(i?'B':'A')+' 예상 데미지'),el('h2',fmt(d)),
      '필요 타수 '+(d>0&&m.hp!=null?fmt(Math.ceil(m.hp/d)):'-'),
      el('p','적용 상대 속성값 '+fmt(effectiveElement(m.elv,val(specs[i].decrease)))),
      warnings[i]?el('strong','내 속성값이 너무 낮아서 이 식으로는 실제와 다를 수 있어'):''))),
      el('b','A 대비 B 증가율 '+pct(ds[0]>0&&ds[1]!=null?(ds[1]/ds[0]-1)*100:null)))
  }
  load()
}
function render() {
  let [tab,id,idx]=location.hash.slice(1).split('/')
  if(!Object.hasOwn(tabs,tab)) tab='monster'
  main.replaceChildren()
  nav.replaceChildren(...Object.entries(tabs).map(([k,t])=>{
    const a=link(k,t)
    if(k===tab) a.setAttribute('aria-current','page')
    return a
  }))
  if(tab==='enhance') enhanceView()
  else if(tab==='damage') damageView(id,idx)
  else {
    if(tab==='skill') main.append(el('div.switch',link('skill','용병 스킬'),link('skill/books','주술 비법')))
    if(tab==='skill'&&id==='books') spellView()
    else catalog(tab,id)
  }
  window.scrollTo(0,0)
  if(focusDetail) focusHeading()
  focusDetail=false
}
async function init(){
  ;[monsters,items,recipes,dismantle,skills,spells,gear]=await Promise.all(files.map(async file=>{
    const r=await fetch('./data/'+file+'.json')
    if(!r.ok) throw Error('자료 오류')
    return r.json()
  }))
  byCode=new Map(items.map(x=>[x.code,x]))
  dismantle=dismantleIndex(dismantle)
  for(const x of [...monsters,...items,...recipes,...skills]) {
    x.search=index([x.name??name(x.out),x.cat,x.sub,x.station,x.kind,x.code,...(x.who||[])].join(' '))
  }
  skills.forEach((s,i)=>s.idx=i)
  window.onhashchange=render
  render()
}
init().catch(e=>{main.textContent='자료를 불러오지 못했어. 새로고침해 줘.';console.error(e)})
