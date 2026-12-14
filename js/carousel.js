(function(){
  var track=document.getElementById('track');if(!track)return;
  var dotsEl=document.getElementById('dots'),prev=document.getElementById('prev'),next=document.getElementById('next');
  var slides=[].slice.call(track.children),dots=[];
  slides.forEach(function(_,i){
    var b=document.createElement('button');b.type='button';b.className='dot';b.setAttribute('aria-label','Go to screenshot '+(i+1));
    b.addEventListener('click',function(){go(i)});dotsEl.appendChild(b);dots.push(b);
  });
  function current(){
    var left=track.scrollLeft,best=0,bd=1e9;
    slides.forEach(function(s,i){var d=Math.abs(s.offsetLeft-track.offsetLeft-left);if(d<bd){bd=d;best=i}});
    if(track.scrollLeft+track.clientWidth>=track.scrollWidth-4)best=slides.length-1;
    return best;
  }
  function go(i){
    i=Math.max(0,Math.min(slides.length-1,i));
    track.scrollTo({left:slides[i].offsetLeft-track.offsetLeft,behavior:'smooth'});
  }
  function update(){
    var c=current();
    dots.forEach(function(d,i){if(i===c)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current')});
    prev.disabled=c===0;next.disabled=c===slides.length-1;
  }
  prev.addEventListener('click',function(){go(current()-1)});
  next.addEventListener('click',function(){go(current()+1)});
  track.addEventListener('keydown',function(e){
    if(e.key==='ArrowRight'){e.preventDefault();go(current()+1)}
    if(e.key==='ArrowLeft'){e.preventDefault();go(current()-1)}
  });
  var t;track.addEventListener('scroll',function(){clearTimeout(t);t=setTimeout(update,60)},{passive:true});
  window.addEventListener('resize',update);update();
})();
