const axios = require('axios');

async function test() {
  try {
    const res = await axios.post('http://localhost:3000/api/auth/login', {username: 'psych', password: '123456'});
    
    console.log(res.data);
    const token = res.data.token;
    
    // Create consultation
    const res2 = await axios.post('http://localhost:3000/api/students', {
      name: 'Test',
      class: '1班',
      grade: '高一',
    }, {
       headers: { Authorization: "Bearer " + token }
    });
    console.log(res2.data);
  } catch (e) {
    if (e.response) {
      console.log('Error data:', e.response.data);
    } else {
      console.log(e);
    }
  }
}

test();
