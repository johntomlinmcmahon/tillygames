// Shows live play counts (GoatCounter page views of each game's play URL).
// Needs "Allow adding visitor counts on your website" enabled in GoatCounter settings.
(function(){
  var cache={};
  function load(path){
    if(!cache[path]){
      cache[path]=fetch('https://tillygames.goatcounter.com/counter/'+encodeURIComponent(path)+'.json')
        .then(function(r){if(!r.ok)throw 0;return r.json()})
        .then(function(d){var n=parseInt(String(d.count).replace(/[^0-9]/g,''),10);return n>0?n:0})
        .catch(function(){return 0});
    }
    return cache[path];
  }
  var fact=document.getElementById('plays-fact');
  if(fact)load(fact.getAttribute('data-path')).then(function(n){
    if(!n)return;
    document.getElementById('plays-count').textContent=n.toLocaleString('en-US');
    fact.hidden=false;
  });
  [].forEach.call(document.querySelectorAll('[data-plays-path]'),function(el){
    load(el.getAttribute('data-plays-path')).then(function(n){
      if(!n)return;
      el.textContent=' · '+n.toLocaleString('en-US')+(n===1?' play':' plays');
      el.hidden=false;
    });
  });
})();
