const axios = require('axios');
axios.post('http://127.0.0.1:3000/api/auth/login', {username: 'admin', password: '123456'}).then(res => {
  const token = res.data.token;
  axios.get('http://127.0.0.1:3000/api/structure', { headers: { Authorization: `Bearer ${token}` }})
       .then(r => console.log('Structure:', JSON.stringify(r.data, null, 2)))
       .catch(e => console.error('Structure GET ERROR:', e.response?.data || e.message));
});
