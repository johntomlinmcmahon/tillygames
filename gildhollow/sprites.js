// Gildhollow art. Every sprite is the left half of a 16-wide picture; the right half is its mirror.
// a main, b shade, c light, k black, w white, r red, s skin, y gold, d wood, e steel, f steel shade
const SPRITES = (() => {
  const A = {
    slime: ['........','.......a','.....aaa','....acca','...accaa','..aacaaa','..aaaaaa','.aaaakka','.aaaawka','.aaaakka','aaaaaaaa','aabaaakk','bbbaabaa','.bbbbbbb'],
    bat: ['b.......','bb......','bab..b..','baab.bb.','baaabaaa','baaaaaaa','baaaarra','baabarra','bab.aaaa','bb..awak','b....waa','......aa','.......b'],
    mush: ['.....aaa','...aaaca','..aaccaa','.aaaccaa','.aaaaaaa','acaaaaca','aaaaaaaa','aaaaaaaa','.bb.cccc','...cckcc','...cckcc','...ccccc','...cccck','...bcccc','....bbbb'],
    skel: ['....aaaa','...aaccc','...accaa','...akkka','...akkra','...aaaab','....akak','......bb','..aa.aca','.aa.abbb','.a...aca','.a..abbb','.aa...aa','....aaaa','....a...','....a...','...aa...'],
    spider: ['..bb....','.b..b...','b....b..','b.bb.b.a','.b..b.aa','b....aca','b.bbbaac','.b..aaaa','b..baaaa','b.bbakak','.b..aaka','.b..aaaa','b..b.waa','b..b..w.'],
    beetle: ['...b....','....b...','.....bbb','....bbbb','....bkkb','.b.bbbbb','.bbaaaab','..aaccab','b.acaaab','bbacaaab','..aaaaab','.baaaaab','b.aaaaab','b..aaaab','.b..bbbb'],
    eye: ['.....aaa','...aaaaa','..aacwww','.aacwwww','.acwwwrr','aawwwrrr','aawwrrkk','aawwrrkk','.aawwrrr','.aaawwrr','..aaawww','...aaaaa','..b.bbbb','..b..b.b','...b.b..','..b.b..b'],
    crab: ['.aa.....','a.aa....','a..aa.k.','aa.aa.a.','.aaab.a.','..ab.aaa','..abaaca','.bbacccc','b.aaacaa','bbaaaaaa','b.aaaakk','.bbaaaaa','b.b.bbbb','..b.b...'],
    ghost: ['.....ccc','...ccaaa','..caaaaa','..caaaaa','.caakkaa','.caakkaa','.caaaaaa','.caaaaak','caaaaakk','caaaaaak','.caaaaaa','.aaaaaaa','.aabaaba','..b..ab.','..b...b.'],
    snake: ['.....aaa','....aaca','...aaaaa','..aakwaa','..aakkaa','.aaaaaaa','.aabaaar','.aabbacc','.aabbacr','.aaabacc','..aaaacc','...aaacc','..bbaaaa','.baaaacc','baaaaaaa','baabbbbb','.bbbbbbb'],
    imp: ['.b......','.bb.....','.bb.....','..bbaaaa','...aacaa','a.aawwaa','aaaawkaa','.aaaaaaa','...aawkw','....akkk','.a..aaaa','.aaaaacc','...aaacc','....aaaa','....aa..','...bb...'],
    reaper: ['......bb','....bbaa','...baaaa','..baakkk','..bakkkk','..bakrrk','..baakkk','..bbaakk','.bbaaaaa','.baacaaa','cbaacaaa','c.bacaaa','..bacaaa','..bacaab','..b.ab.b','....b...'],
    knight: ['.......r','......rr','....aaca','...aacca','...aaaaa','...bkkka','...bkrka','...aabab','.aaabbab','aacabaaa','aaa.aaca','.bb.aaca','.aa.aaaa','.bb.bbbb','....aa..','....aa..','...bbb..'],
    golem: ['....aaaa','....acaa','....arra','....aaaa','.aaa.bbb','aacaaaaa','acaaaccc','aab.acrr','aab.acrr','aaa.accc','aaa.aaaa','bbb.bbbb','....aab.','....aab.','...aaab.','...bbbb.'],
    drake: ['.c......','.cc.....','..cc.aaa','...caaca','...aaaaa','a..aakra','aa.aarka','aaaaaaaa','abaaaaca','abbaaakk','a.baawkw','a.b.aaww','..baaccc','.baaacca','.baaaccc','.baaacca','bbbaaccc','kwbbaaaa'],
    hero: ['.....aaa','....aaaa','...aacaa','...aasss','...assss','...asksk','...assss','....asss','...baaya','..baacaa','.abaacaa','.abbaaaa','.s.bbbbb','...baaaa','....dd..','....dd..'],
  };
  const I = {
    weapon: ['.......w','......we','......we','......we','......we','......we','......we','......we','......fe','....y.fe','....yyyy','.......d','.......d','......yy'],
    staff: ['.....aaa','....aaca','....acaa','....aaaa','.....aaa','.....yyy','.......d','.......d','.......d','.......d','.......d','.......d','.......d','.......y'],
    shield: ['.yyyyyyy','.yeeeeey','.yeweeay','.yeweeay','.yeeaaaa','.yeeaaaa','.yeeeeay','..yeeeay','..yffeey','...yffey','....yffy','.....yyy','.......y'],
    armor: ['..yy....','.yeeyy..','yeeeeeyy','yeweeeee','yeweeeee','.yyeweee','..yeeeaa','..yeeeaa','..yeeeee','..yffeee','..yfffee','..yyyyyy'],
    helm: ['.....yyy','...yyeee','..yeewee','..yewwee','.yeeeeee','.yeeeeee','.yyyyyyy','.yekkkky','.yekkkky','.yeeeeey','.yffeeky','..yfffky','...yyyyy'],
    ring: ['......aa','.....acc','.....aaa','......aa','.....yyy','...yyyyy','..yyy...','..yy....','..yy....','..yy....','..yyy...','...yyyyy','.....yyy'],
    potion: ['......dd','......dd','.....www','......wa','......wa','.....waa','....waaa','...waaca','...wacaa','...waaaa','...waaaa','....waaa','.....www'],
    wings: ['.cc.....','cccc....','cacccc..','caaccccc','.caacccy','.ccaacyy','..caacyy','..ccaccy','...cac.y','...ccc..','....cc..'],
    rune: ['....eeee','...eeeee','..eeeeee','..eeaaaa','..eeaeee','.eeeaeaa','.eeeaeee','.eeeaaaa','.feeeeea','.ffeeeea','..ffeeee','...fffff'],
    gem: ['.....ccc','...ccaaa','..caaccc','.caacaaa','.caaaaaa','..baaaaa','...baaaa','....baaa','.....baa','......bb'],
    coins: ['........','......yy','....yywy','....yyyy','....bbbb','..yyyyyy','.yywyybb','.yyyybyy','.bbbbyyw','..bbbyyy','.....bbb'],
    chest: ['.ddddddd','ddccdddd','dcdddddd','dddddddd','yyyyyyyy','bbbbbbyy','ddddddyk','dcddddyy','dddddddd','bbbbbbbb','.bbbbbbb'],
    open: ['.bbbbbbb','bkkkkkkk','bkkkkkkk','bbbbbbbb','yyyyyyyy','bkkkkkkk','ddddddyy','dcddddyy','dddddddd','bbbbbbbb','.bbbbbbb'],
    well: ['.......w','....a.wa','......wa','...a..aa','.....eaa','..eeeeee','.eaaaaca','.eacaaaa','.eeeeeee','..ffffff','....feee','....feee','...feeee','..ffffff'],
    stall: ['.rrwwrrw','rrrwwrrw','rrrwwrrw','rr.ww.rr','.d......','.d...aaa','.d..aass','.d..asks','.d..asss','.d...aaa','dddddddd','dcdddddd','bbbbbbbb','bb......','bb......'],
    skull: ['....wwww','...wwwww','..wwwwww','..wkkkww','..wkkkww','..wwwwwk','...wwwww','....wkwk','....wwww'],
  };
  const FIX = { k: '#1c1216', w: '#fff8ea', r: '#e5484d', s: '#f0c49a', y: '#e8b93c', d: '#8a5a3a', e: '#aeb6c4', f: '#76809a' };
  const LOOKS = [['#3fb39d', '#23746e', '#8fe6d0'], ['#e0634f', '#97382f', '#ffa58c'], ['#7c6fd0', '#483d8c', '#b8aef4'], ['#e59a3c', '#9b5c22', '#ffd088'], ['#5a9bdc', '#2f5f96', '#a8d3ff'], ['#d56aa6', '#8b3a6a', '#ffb0d6'], ['#8dab46', '#546b28', '#cbe388'], ['#d9cfc0', '#8d8375', '#ffffff']];
  const cache = new Map();
  // Draws once into a small canvas with a dark outline, then reuses it.
  const get = (name, col = ['#c33', '#822', '#f88'], over = {}) => {
    const id = name + col.join() + JSON.stringify(over); if (cache.has(id)) return cache.get(id);
    const rows = A[name] || I[name], h = rows.length, c = document.createElement('canvas'); c.width = 18; c.height = h + 2;
    const g = c.getContext('2d'), pal = { ...FIX, a: col[0], b: col[1], c: col[2], ...over }, px = [];
    rows.forEach((row, y) => { for (let x = 0; x < 8; x++) { const p = row[x]; if (p && p !== '.') px.push([x, y, pal[p]], [15 - x, y, pal[p]]); } });
    g.fillStyle = '#1c1216'; for (const [x, y] of px) g.fillRect(x, y + 1, 3, 1), g.fillRect(x + 1, y, 1, 3);
    for (const [x, y, q] of px) { g.fillStyle = q; g.fillRect(x + 1, y + 1, 1, 1); }
    cache.set(id, c); return c;
  };
  const GILT = { e: '#f2c94c', f: '#b98a24', w: '#fff6c8', y: '#b98a24', d: '#8f6620' };
  const item = it => get(it.art || it.slot, it.gilt ? ['#7fe0d0', '#3fb39d', '#e6fff8'] : it.good ? ['#5a9bdc', '#2f5f96', '#a8d3ff'] : ['#c9604f', '#8d3a30', '#ff9d88'], it.gilt ? GILT : {});
  const supply = (s) => get(s.art, s.art === 'wings' ? ['#c9b9a4', '#8d8375', '#fff8ea'] : [s.col, s.col, '#ffffff']);
  const GEM = { atk: ['#e5484d', '#8f2430', '#ffb0a8'], def: ['#4c8fe0', '#27548f', '#bfe0ff'], mag: ['#a86ce0', '#5f3592', '#e2c4ff'], hp: ['#4fbf6a', '#27733c', '#c4f5cc'] };
  return { get, item, supply, LOOKS, GEM, GILT, names: { A, I } };
})();
