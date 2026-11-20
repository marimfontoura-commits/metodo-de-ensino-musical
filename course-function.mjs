import { getStore } from '@netlify/blobs';
import { handleCourse } from './course.mjs';
import { handleMusicRequest } from './accounts.mjs';

export const config = {path:['/api/course','/api/session','/api/students','/api/progress']};

function openStore(name) {
  const blob = getStore({name, consistency:'strong'});
  return {
    read(key) { return blob.getWithMetadata(key, {type:'json'}); },
    async write(key, data, etag) {
      const result = await blob.setJSON(key, data, etag ? {onlyIfMatch:etag} : {onlyIfNew:true});
      return result.modified;
    },
    async list(prefix) {
      const students = [];
      for await (const page of blob.list({prefix, paginate:true})) {
        for (let i = 0; i < page.blobs.length; i += 12) {
          const rows = await Promise.all(page.blobs.slice(i, i + 12).map(({key}) => this.read(key)));
          students.push(...rows.filter(Boolean).map(row => row.data));
        }
      }
      return students;
    }
  };
}

export default function handler(request, context) {
  const content = openStore('music-course');
  const courseStore = {
    read:() => content.read('course'),
    write:(data,etag) => content.write('course',data,etag)
  };
  return handleMusicRequest(request, {
    env:process.env, ip:context?.ip ?? 'local', store:openStore('music-students'),
    course:(incoming, user) => handleCourse(incoming, user, courseStore),
    async publishedIds() {
      const response = await handleCourse(new Request(new URL('/api/course', request.url)),
        {id:'progress', email:'Aluno', roles:[]}, courseStore);
      if (!response.ok) throw new Error('Trilha indisponível');
      const {course} = await response.json();
      return new Set(course.flatMap(lesson => lesson.materials.map(item => item.id)));
    }
  });
}
