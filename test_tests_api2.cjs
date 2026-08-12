const axios = require('axios');
axios.post('http://127.0.0.1:3000/api/auth/login', {username: 'admin', password: '123456'}).then(res => {
  const token = res.data.token;
  axios.post('http://127.0.0.1:3000/api/students', { name: 'Test UI Simulation', class: '30级2班', grade: '30级' }, { headers: { Authorization: `Bearer ${token}` }})
       .then(r => {
           const studentId = r.data.id;
           console.log("Got studentId", studentId);
           axios.post('http://127.0.0.1:3000/api/tests', { 
               studentId, testType: 'SCL90',
               score: 10, suggestion: 'good', date: new Date().toISOString()
           }, { headers: { Authorization: `Bearer ${token}` }})
           .then(r2 => console.log('Tests POST SUCCESS'))
           .catch(e => console.error('Tests POST ERROR:', e.response?.data || e.message));
       })
       .catch(e => console.error('Students POST ERROR:', e.response?.data || e.message));
}).catch(e => console.error('LOGIN ERROR:', e));
