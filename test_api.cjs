const axios = require('axios');
axios.post('http://127.0.0.1:3000/api/auth/login', {username: 'admin', password: '123456'}).then(res => {
  const token = res.data.token;
  axios.post('http://127.0.0.1:3000/api/students', { grade: '23级', class: '1班', name: 'Test Student' }, { headers: { Authorization: `Bearer ${token}` }})
       .then(r => console.log('Students POST SUCCESS'))
       .catch(e => console.error('Students POST ERROR:', e.response?.data || e.message));
}).catch(e => console.error('LOGIN ERROR:', e.response?.data || e.message));
