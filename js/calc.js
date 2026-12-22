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
      if (!rows.has(key)) rows.set(key,{key,code,plus,need:0,buy:0,left:Number(entry.stock)||0,price:entry.price})
      const row = rows.get(key), amount = n*runs
      row.need += amount
      const shortage = Math.max(0,amount-row.left)
      row.left = Math.max(0,row.left-amount)
      const cycle = chain.includes(code)
      const options = cycle ? [] : recipes.filter(r=>r.out===code)
      const sub = options.find(r=>r.id===choices[id])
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
    if (row.buy && (row.price == null || row.price==='')) missing++
    else if (row.buy) total += row.buy*row.price
  }
  return {tree,rows:[...rows.values()],fees,unknown,enhancement,produced,total,missing}
}

export function sale(total, produced, price, percent) {
  return [total/produced,produced*price*(1-percent/100)-total]
}
