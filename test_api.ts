import http from 'http';

http.get('http://127.0.0.1:3000/api/dashboard', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('DASHBOARD RESPONSE:', data.substring(0, 500)));
}).on('error', err => console.error(err));

http.get('http://127.0.0.1:3000/api/structure', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => console.log('STRUCTURE RESPONSE:', data.substring(0, 500)));
}).on('error', err => console.error(err));
