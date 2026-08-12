const axios = require('axios');
axios.post('http://127.0.0.1:3000/api/auth/login', {username: 'admin', password: '123456'}).then(res => {
  const token = res.data.token;
  axios.put('http://127.0.0.1:3000/api/users/2', { isLocked: true }, { headers: { Authorization: `Bearer ${token}` }})
       .then(r => console.log('Users PUT SUCCESS'))
       .catch(e => console.error('Users PUT ERROR:', e.response?.data || e.message));
}).catch(e => console.error('LOGIN ERROR:', e));
