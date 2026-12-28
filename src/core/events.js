export function createEvents(){
  const map = new Map();
  return {
    on(n, f){ (map.get(n) || map.set(n, new Set()).get(n)).add(f); return () => map.get(n).delete(f); },
    emit(n, d = {}){ map.get(n)?.forEach(f => { try { f(d); } catch (e) { console.error(n, e); } }); }
  };
}
