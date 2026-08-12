const axios = require('axios');
axios.post('http://127.0.0.1:3000/api/auth/login', {username: 'admin', password: '123456'}).then(res => {
  const token = res.data.token;
  axios.post('http://127.0.0.1:3000/api/tests', { 
    name: 'Psycho Test', class: '30级2班', grade: '30级', testType: 'SCL90',
    score: 10, suggestion: 'good', date: new Date().toISOString()
  }, { headers: { Authorization: `Bearer ${token}` }})
       .then(r => console.log('Tests POST SUCCESS'))
       .catch(e => console.error('Tests POST ERROR:', e.response?.data || e.message));
}).catch(e => console.error('LOGIN ERROR:', e));
