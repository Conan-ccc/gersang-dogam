export function dismantleIndex(records) {
  const index=new Map()
  for(const record of records) {
    const match=record.name.match(/^(\d+등급)\s*<([^>]+)>\s*(.+)$/)
    if(!match) continue
    const [,grade,spell,name]=match
    if(!index.has(name)) index.set(name,[])
    index.get(name).push({grade,spell,out:record.out})
  }
  return index
}

export function skillIndex(raw,length) {
  return /^\d+$/.test(raw) && Number(raw)<length ? Number(raw) : 0
}

export function cleanInventory(input) {
  const result={}
  const record=x=>x!==null && typeof x==='object' && !Array.isArray(x)
  if(!record(input)) return result
  for(const [key,entry] of Object.entries(input)) {
    if(!/^\d+\+\d+$/.test(key)||!record(entry)) continue
    for(const field of ['price','stock']) {
      const n=entry[field]
      if(Number.isFinite(n)&&n>=0) (result[key]??={})[field]=n
    }
  }
  return result
}

export function drop(rate, count) {
  if (rate == null) return [null, null]
  const p = rate / 100000
  return [count * p, count ? -Math.expm1(count * Math.log1p(-p)) * 100 : 0]
}

export function enhance(rates, pity, start, end, score, k, cost, aid) {
  return rates.slice(start, end).map((rate, index) => {
    const p = Math.min(1, (rate + 10*k)/1000)
    const max = 1 + Math.max(0, Math.ceil((pity[rate] - (index ? 0 : score))/(100 + 4*k)))
    const mean = (1 - (1-p)**max)/p
    return {level:start+index+1, p:max === 1 ? 1 : p, max, mean, cost:mean*(cost+k*aid)}
  })
}

export function resistance(res, reduction) {
  return Math.max(.014, Math.min(.43, (215-Math.min(260,res-reduction)*.8)/500))
}

export function element(me, a, enemy, b) {
  const wins = {물:'불', 불:'바람', 바람:'뇌전', 뇌전:'물'}
  if (wins[me] === enemy) return a >= b ? 1+a/100 : Math.max(0,1+(3*a-b)/200)
  if (wins[enemy] === me) return Math.max(.1,1-b/100)
  return a >= b ? 1 : Math.max(.1,1-1.5*(b-a)/100)
}

export function monsterElement({el,elv}) {
  return el || (elv>0 ? '종류 미확인' : '무속성')
}

// Only the favorable matchup can fall below the other matchups' 0.1 floor.
export function lowElementWarning(me,a,enemy,b) {
  return b!=null && element(me,a,enemy,b)<.1-Number.EPSILON
}

export function effectiveElement(value, decrease) {
  return value == null ? null : Math.max(0,value-decrease)
}

export function damage(coef, stats, res, reduction, me, a, enemy, b, bonus, acc=null, decrease=0) {
  if (enemy==='종류 미확인') return null
  if ([...coef,...stats,res,reduction,a,b,bonus].includes(null)) return null
  const base = coef.reduce((sum,c,i)=>sum+c*(i===6 ? 1 : stats[i]),0)
  return Math.floor(base*(acc===null ? 1 : acc/70)*resistance(res,reduction)
    *element(me,a,enemy,effectiveElement(b,decrease))*(1+bonus/100))
}

// Consume stock once across branches and reuse surplus from rounded batches.
export function craft(root, quantity, recipes, choices={}, inventory={}) {
  inventory=cleanInventory(inventory)
  const rows = new Map(), tree = []
  let fees = 0, unknown = false, enhancement = false
  function visit(recipe, need, ancestors, path) {
    const runs = Math.ceil(need/recipe.yield)
    if (runs && recipe.fee == null) unknown = true
    else if (runs) fees += recipe.fee*runs
    const chain = [...ancestors, recipe.out]
    recipe.mats.forEach(([code,n,plus],i)=>{
      const key = code+'+'+plus, id = path+'/'+i
      const entry = inventory[key] || {}
      if (!rows.has(key)) rows.set(key,{key,code,plus,need:0,buy:0,left:entry.stock??0,price:entry.price})
      const row = rows.get(key), amount = n*runs
      row.need += amount
      const cycle = chain.includes(code)
      const options = cycle ? [] : recipes.filter(r=>r.out===code)
      const sub = options.find(r=>r.id===choices[id])
      // Reserve stock for direct production first. Settle purchases after all batches.
      const shortage = sub ? Math.max(0,amount-row.left) : amount
      if(sub) row.left = Math.max(0,row.left-amount)
      tree.push({code,plus,amount,id,depth:ancestors.length,cycle,options,sub,shortage})
      if (sub && shortage) {
        if (plus) enhancement = true
        row.left += visit(sub,shortage,chain,id+'/'+sub.id)-shortage
      } else row.buy += shortage
    })
    return runs*recipe.yield
  }
  const produced = visit(root,quantity,[],root.id)
  let total = fees, missing = 0
  for (const row of rows.values()) {
    const used=Math.min(row.left,row.buy)
    row.buy-=used
    row.left-=used
    if (row.buy && (row.price == null || row.price==='')) missing++
    else if (row.buy) total += row.buy*row.price
  }
  return {tree,rows:[...rows.values()],fees,unknown,enhancement,produced,total,missing}
}

export function sale(total, produced, price, percent) {
  return [total/produced,produced*price*(1-percent/100)-total]
}
