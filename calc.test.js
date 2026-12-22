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
