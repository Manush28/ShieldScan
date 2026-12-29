const ui = (() => {
  const get = selector => document.querySelector(selector);
  const win = get('.window');
  const page = win.classList.contains('page');
  const info = get('.info'), more = get('.more'), action = get('.action');
  let visible;
  const states = {
    PENDING: {
      label:'Checking', title:'Checking this page', text:'Looking for warning signs.',
      details:'Checking the site address and available sign-in information.',
      tone:[176,130,255], accent:'#c6a4ff'
    },
    LOW_RISK: {
      label:'Low risk', title:'No strong warning signs', text:'Only the site address was checked.',
      details:'The sign-in form hasn’t been assessed. Check the address before entering personal information.',
      button:'Scan again', tone:[88,215,165], accent:'#96e8b9',
      icon:'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M7 12l3.5 3.5L17 9'
    },
    REVIEW: {
      label:'Review', title:'Check before signing in', text:'The detector flagged this site for review.',
      details:'Check the address against the service you intended to visit. The current detector only checks the site origin.',
      button:'Leave site', tone:[255,166,80], accent:'#ffbe65', icon:'M12 3L22 21H2ZM12 10v4m0 3v.2'
    },
    HIGH_RISK: {
      label:'High risk', title:'Avoid signing in here', text:'The detector flagged this site as high risk.',
      details:'The warning is based on the site origin. Avoid entering personal information. Open the service from a known bookmark instead.',
      button:'Leave site', tone:[255,81,91], accent:'#ff8d81', icon:'M8 2h8l6 6v8l-6 6H8l-6-6V8ZM12 7v6m0 4v.2'
    },
    UNKNOWN: {
      label:'Incomplete', title:'Scan unavailable', text:'No complete assessment is available.',
      details:'Site access, the detector or a required check may be unavailable. Try again before entering personal information.',
      button:'Try again', tone:[168,172,197], accent:'#d6d3e4', icon:'M9 2.5a10 10 0 0 0 0 19M15 2.5a10 10 0 0 1 0 19'
    }
  };
  function details(show) {
    info.hidden = !show;
    more.setAttribute('aria-expanded',String(show));
    more.textContent = show ? 'Hide details' : visible === 'HIGH_RISK' ? 'Why this warning?' : 'View details';
    if(show && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      info.animate([{opacity:0,transform:'translateY(-5px) scale(.95)'},{opacity:1,transform:'none'}],
        {duration:260,easing:'cubic-bezier(.2,.8,.2,1)'});
  }
  function show(verdict, host = '', evidence = '') {
    if(!Object.hasOwn(states,verdict)) verdict='UNKNOWN';
    const s = evidence === 'manual' ? {
      ...states.UNKNOWN, label:'Manual check', title:'Check this page', icon:'',
      text:'Scan once or enable monitoring for this page.',
      details:'The local FastAPI service receives the site origin and may use external checks. Form observations stay in the browser. Monitoring ends on navigation.',
      button:'Scan now'
    } : states[verdict];
    visible = verdict;
    win.style.setProperty('--label',s.accent);
    get('.state span').textContent=s.label;
    get('.state svg').style.display=s.icon?'block':'none';
    get('.state path').setAttribute('d',s.icon || '');
    get('.headline').textContent=s.title;
    get('.addr').textContent=host;
    get('.description').textContent=s.text;
    info.textContent=s.details;
    if(evidence === 'access') {
      get('.description').textContent='Page access is unavailable. Reopen ShieldScan on a permitted page.';
    } else if(evidence === 'destination' && verdict === 'REVIEW') {
      get('.description').textContent='This form points to another site.';
      info.textContent='The form lists a different origin as its destination. This can be normal for a sign-in provider.';
    } else if(evidence === 'domain' && verdict === 'HIGH_RISK') {
      get('.description').textContent='This site may be impersonating a trusted service.';
      info.textContent='The domain differs from the expected domain. Open the service from a known bookmark instead.';
    } else if(evidence === 'form' && verdict === 'UNKNOWN') {
      get('.description').textContent='The form check is unavailable.';
    } else if(evidence === 'timeout' && verdict === 'UNKNOWN') {
      get('.description').textContent='The detector did not respond.';
    }
    action.hidden=!s.button;
    action.textContent=page && verdict==='UNKNOWN'?'Close warning':s.button || '';
    more.hidden=!s.button || (page && verdict==='UNKNOWN');
    get('.error').textContent='';
    details(false);
  }
  function error(message){get('.error').textContent=message;}
  more.onclick=()=>details(info.hidden);
  return {show,details,error,action,more};
})();
