const fs = require('fs');
const axios = require('axios');
const FormData = require('form-data');

async function test() {
  const form = new FormData();
  fs.writeFileSync('test.txt', 'hello world');
  form.append('file', fs.createReadStream('test.txt'));
  try {
    const res = await axios.post('http://localhost:3000/api/upload', form, {
      headers: {
        ...form.getHeaders()
      }
    });
    console.log(res.data);
  } catch (e) {
    if (e.response) console.log(e.response.data);
    else console.log(e.message);
  }
}
test();
