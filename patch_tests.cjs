const fs = require('fs');
let s = fs.readFileSync('src/App.tsx', 'utf8');

s = s.replace(`      const payload = { ...values, studentId: st.id };
      delete payload.name;`, `      const payload = { ...values, studentId: st.id };
      if (payload.testType) {
          payload.testName = payload.testType;
          delete payload.testType;
      }
      delete payload.name;`);

fs.writeFileSync('src/App.tsx', s);
