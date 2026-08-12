const fs = require('fs');
let content = fs.readFileSync('src/App.tsx', 'utf-8');

const importTarget = "LogoutOutlined, UploadOutlined,";
const importReplace = "LogoutOutlined, UploadOutlined, InboxOutlined,";
content = content.replace(importTarget, importReplace);

const uploadTarget = `<Form.Item label="附件上传 (图片/协议)" name="fileUpload" valuePropName="fileList" getValueFromEvent={(e) => Array.isArray(e) ? e : e?.fileList} rules={[{required:true, message: '必须上传凭证'}]}>
             <Upload customRequest={customUpload} maxCount={1} listType="picture">
               <Button icon={<UploadOutlined />}>上传文件</Button>
             </Upload>
           </Form.Item>`;

const uploadReplace = `<Form.Item label="附件上传 (图片/协议)" name="fileUpload" valuePropName="fileList" getValueFromEvent={(e) => Array.isArray(e) ? e : e?.fileList} rules={[{required:true, message: '必须上传凭证'}]}>
             <Upload.Dragger customRequest={customUpload} maxCount={1} listType="picture" className="bg-gray-50 border-dashed border-gray-300 hover:border-indigo-500 hover:bg-indigo-50 transition-all rounded-xl p-4">
                 <p className="ant-upload-drag-icon text-center">
                     <InboxOutlined className="text-4xl text-indigo-500" />
                 </p>
                 <p className="ant-upload-text text-gray-700 font-medium mt-2 text-center">点击或将文件拖拽到此区域进行上传</p>
                 <p className="ant-upload-hint text-gray-400 text-sm mt-1 text-center">支持单次上传图片或文件文档凭证</p>
             </Upload.Dragger>
           </Form.Item>`;

content = content.replace(uploadTarget, uploadReplace);

fs.writeFileSync('src/App.tsx', content);
