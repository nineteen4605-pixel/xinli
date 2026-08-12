const axios = require('axios');

async function test() {
  try {
    const res = await axios.post('http://localhost:3000/api/auth/login', {username: 'psych', password: '123456'});
    
    console.log(res.data);
    const token = res.data.token;
    
    // Create consultation
    const res2 = await axios.post('http://localhost:3000/api/consultations', {
      studentId: 1,
      teacherId: 1,
      date: new Date().toISOString(),
      type: "面谈",
      topic: "学习压力测试",
      content: "测试测试",
      isSharedWithHeadTeacher: true,
      isSharedWithGradeManager: true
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
