import test from 'node:test'
import assert from 'node:assert/strict'
import {drop, craft, sale, enhance, resistance, element, damage, monsterElement, effectiveElement} from './js/calc.js'
import monsters from './data/monsters.json' with {type:'json'}
import gear from './data/enhance.json' with {type:'json'}
import recipes from './data/recipes.json' with {type:'json'}

test('종류 미확인 5종은 무속성에서 제외하고 직접 선택 전 계산 보류',()=>{
  const unknown=monsters.filter(m=>monsterElement(m)==='종류 미확인')
  assert.deepEqual(unknown.map(m=>m.code).sort(),['I11','J124','J125','J38','J39'])
  assert.equal(monsterElement({el:'',elv:0}),'무속성')
  assert.equal(monsterElement({el:'물',elv:400}),'물')
  assert.equal(damage([1],[100],0,0,'물',0,monsterElement(unknown[0]),20,0),null)
})

test('상대 속성값을 감소시킨 뒤 상성 적용, 최솟값 0',()=>{
  assert.equal(effectiveElement(40,10),30)
  assert.equal(effectiveElement(40,90),0)
  assert.equal(effectiveElement(null,10),null)
  const hit=n=>damage([1],[1000],0,0,'불',20,'물',40,0,null,n)
  assert.equal(hit(0),258)
  assert.equal(hit(40),430)
  assert.equal(hit(100),430)
})

test('드랍 10만분율과 독립 시행',()=>{
  assert.deepEqual(drop(50000,2),[1,75])
  assert.deepEqual(drop(100000,0),[0,0])
  assert.deepEqual(drop(null,1),[null,null])
  assert.equal(drop(5500,1000)[0],55)
})
const root={id:'r',out:1,yield:2,fee:100,mats:[[2,3,0],[3,2,0]]}
const sub={id:'s',out:2,yield:3,fee:20,mats:[[3,1,0]]}
test('산출량 올림, 중간재 보유 차감과 공통 재료 합산',()=>{
  const p=craft(root,3,[sub],{'r/0':'s'},{'2+0':{stock:2},'3+0':{stock:1,price:10}})
  assert.equal(p.produced,4)
  assert.equal(p.rows[1].need,6)
  assert.equal(p.rows[1].buy,5)
  assert.equal(p.total,290)
  assert.equal(p.missing,0)
  assert.deepEqual(sale(p.total,4,100,10),[72.5,70])
})
test('순환 중단과 미입력 단가',()=>{
  const p=craft(root,1,[root,{...sub,mats:[[1,1,0]]}],{'r/0':'s','r/0/s/0':'r'})
  assert.ok(p.tree[1].cycle)
  assert.equal(p.missing,2)
})
test('진화 재료 강화 구별과 미상 수수료',()=>{
  const p=craft(recipes.find(r=>r.id==='ev:3'),1,recipes,{}, {'322+0':{stock:10}})
  assert.equal(p.rows[0].plus,5)
  assert.equal(p.rows[0].buy,1)
  assert.ok(p.unknown)
})
for(const [k,expected] of [[0,'68.3'],[10,'40.0']]) test('200레벨 무기 보조제 '+k,()=>{
  const list=enhance(gear.groups[0].rates,gear.pity,0,10,0,k,100,5)
  assert.equal(list.reduce((sum,r)=>sum+r.mean,0).toFixed(1),expected)
  assert.equal(list[0].cost,list[0].mean*(100+k*5))
})
test('천장 점수는 첫 단계만 반영',()=>{
  const [first,next]=enhance(gear.groups[0].rates,gear.pity,0,2,500,10,0,0)
  assert.equal(first.mean,1)
  assert.equal(first.max,1)
  assert.equal(next.max,5)
})
test('저항 상한 및 음수',()=>{
  assert.equal(resistance(300,0),.014)
  assert.equal(resistance(10,30),.43)
})
test('속성 유리, 중립, 불리와 하한',()=>{
  assert.equal(element('물',50,'불',40),1.5)
  assert.equal(element('물',10,'불',50),.9)
  assert.equal(element('땅',0,'물',20),.7)
  assert.equal(element('물',0,'물',90),.1)
  assert.equal(element('물',20,'뇌전',100),.1)
  assert.equal(element('불',20,'물',50),.5)
})
test('고정 계수, 명중률, 증가율과 마지막 버림',()=>{
  const args=[[2,0,0,0,0,0,1],[100,0,0,0,0,0],0,0,'물',50,'불',10,20]
  assert.equal(damage(...args),155)
  assert.equal(damage(...args,35),77)
})
test('강화 재료 직접 제작 시 강화비 누락 표시',()=>{
  const p=craft({...root,mats:[[2,1,5]]},1,[sub],{'r/0':'s'})
  assert.ok(p.enhancement)
  assert.equal(p.rows[0].buy,0)
  assert.equal(p.rows[1].buy,1)
})
test('제작 잉여분을 다음 가지에서 재사용',()=>{
  const p=craft({...root,mats:[[2,1,0],[2,2,0]]},1,[sub],{'r/0':'s','r/1':'s'})
  assert.equal(p.fees,120)
  assert.equal(p.rows[1].need,1)
})

import {dismantleIndex,cleanInventory,skillIndex,lowElementWarning} from './js/calc.js'
import items from './data/items.json' with {type:'json'}
import records from './data/dismantle.json' with {type:'json'}

test('분해명 접두사 분리와 원본 연결 수',()=>{
  const index=dismantleIndex(records)
  assert.equal(records.length,1268)
  const names=new Set(items.map(i=>i.name))
  let linked=0
  for(const name of names) linked+=index.get(name)?.length??0
  assert.equal(linked,1235)
  assert.deepEqual(['짚신','삼베두건','비호투구'].map(n=>index.get(n).length),[3,5,5])
  assert.equal(index.get('짚신')[0].grade,'1등급')
  assert.equal(index.get('짚신')[0].spell,'대강 만든')
})

test('비정상 저장값은 무시하고 정상 단가와 보유량만 반영',()=>{
  for(const input of [null,123,'hello',[],{'2+0':123},{'2+0':{price:-1,stock:'abc'}},
    {'2+0':{price:Infinity,stock:NaN}},{'2+0':{price:'100',stock:-5}}]){
    assert.deepEqual(cleanInventory(input),{})
    const plan=craft(root,1,[],{},input)
    assert.equal(plan.total,100)
    assert.equal(plan.missing,2)
  }
  assert.deepEqual(cleanInventory({'2+0':{stock:0,price:-2}}),{'2+0':{stock:0}})
})

test('스킬 번호는 배열 범위 내 정수만 허용',()=>{
  for(const raw of ['push','length','constructor','-1','1.2','2','1e0',undefined]) assert.equal(skillIndex(raw,2),0)
  assert.equal(skillIndex('1',2),1)
})

test('유리 속성 배율 0.1 미만 경고와 하한 0 유지',()=>{
  assert.equal(element('뇌전',0,'물',400),0)
  assert.ok(lowElementWarning('뇌전',0,'물',400))
  assert.ok(lowElementWarning('물',0,'불',181))
  assert.ok(!lowElementWarning('물',0,'불',180))
  assert.ok(!lowElementWarning('불',0,'물',400))
})

test('구매와 직접 제작 순서를 바꿔도 잉여분과 재고 차감 결과 동일',()=>{
  for(const stock of [0,1,2]){
    const run=reverse=>{
      const mats=[[2,1,0],[2,2,0]]
      if(reverse) mats.reverse()
      const p=craft({...root,mats},1,[sub],{['r/'+(reverse?0:1)]:'s'},
        {'2+0':{stock,price:300},'3+0':{price:10}})
      return [p.total,p.rows[0].buy,p.rows[0].left,p.fees]
    }
    assert.deepEqual(run(true),run(false))
    if(!stock) assert.deepEqual(run(true),[130,0,0,120])
  }
})
