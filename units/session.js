export function loadSession(persistent=localStorage,temporary=sessionStorage){
 const token=persistent.getItem('units-token')||temporary.getItem('units-token')||'';
 if(token)persistent.setItem('units-token',token);
 temporary.removeItem('units-token');
 return token;
}
export function saveSession(token,persistent=localStorage,temporary=sessionStorage){
 if(token)persistent.setItem('units-token',token);else persistent.removeItem('units-token');
 temporary.removeItem('units-token');
}
