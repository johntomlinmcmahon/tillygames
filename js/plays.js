// Shows live play counts (GoatCounter page views of each game's play URL).
// Needs "Allow adding visitor counts on your website" enabled in GoatCounter settings.
// GoatCounter answers 404 with {"count":"0"} for a page nobody has visited yet, so that is a real zero.
// null means the count could not be loaded; nothing is shown then.
(function(){
  var cache={};
  function load(path){
    if(!cache[path]){
      cache[path]=fetch('https://tillygames.goatcounter.com/counter/'+encodeURIComponent(path)+'.json')
        .then(function(r){if(!r.ok&&r.status!==404)throw 0;return r.json()})
        .then(function(d){var n=parseInt(String(d.count).replace(/[^0-9]/g,''),10);return isNaN(n)?null:n})
        .catch(function(){return null});
    }
    return cache[path];
  }
  function label(n){return n.toLocaleString('en-US')+(n===1?' play':' plays')}
  var fact=document.getElementById('plays-fact');
  if(fact)load(fact.getAttribute('data-path')).then(function(n){
    if(n===null)return;
    document.getElementById('plays-count').textContent=n.toLocaleString('en-US');
    fact.hidden=false;
  });
  [].forEach.call(document.querySelectorAll('[data-plays-path]'),function(el){
    load(el.getAttribute('data-plays-path')).then(function(n){
      if(n===null)return;
      el.textContent=' · '+label(n);
      el.hidden=false;
    });
  });
})();
