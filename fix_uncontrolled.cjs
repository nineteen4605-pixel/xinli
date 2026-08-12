const fs = require('fs');
let code = fs.readFileSync('src/App.tsx', 'utf-8');

code = code.replace(/<input type="date" className="ant-input w-full"\/>/g, '<Input type="date" />');
code = code.replace(/<input type="date"/g, '<Input type="date"');

// also look for any form that is causing uncontrolled error
// in StudentProfile
code = code.replace(/<Form initialValues=\{\{\.\.\.student, supportMembers: student\.supportMembers \? student\.supportMembers\.split\('，'\) : \[\], lifeEvents: student\.lifeEvents \? student\.lifeEvents\.split\('，'\) : \[\]\}\}/g, 
  "<Form initialValues={{...student, supportMembers: student?.supportMembers ? student.supportMembers.split('，') : [], lifeEvents: student?.lifeEvents ? student.lifeEvents.split('，') : []}} key={student?.id || 'new'}");

fs.writeFileSync('src/App.tsx', code);
