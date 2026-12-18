#define GL_SILENCE_DEPRECATION
#include <OpenGL/OpenGL.h>
#include <OpenGL/gl3.h>
#include <stdio.h>
#include <stdlib.h>
int main(){
 CGLPixelFormatAttribute a[]={kCGLPFAOpenGLProfile,(CGLPixelFormatAttribute)kCGLOGLPVersion_3_2_Core,kCGLPFAAllowOfflineRenderers,0};
 CGLPixelFormatObj p;GLint n;CGLContextObj ctx;
 if(CGLChoosePixelFormat(a,&p,&n)||!n||CGLCreateContext(p,0,&ctx)||CGLSetCurrentContext(ctx))return 1;
 printf("GL %s\n",glGetString(GL_VERSION));
 const int w=1440,h=900;
 GLuint fbo,color,vao;glGenVertexArrays(1,&vao);glBindVertexArray(vao);
 glGenFramebuffers(1,&fbo);glBindFramebuffer(GL_FRAMEBUFFER,fbo);
 glGenRenderbuffers(1,&color);glBindRenderbuffer(GL_RENDERBUFFER,color);
 glRenderbufferStorage(GL_RENDERBUFFER,GL_RGBA8,w,h);
 glFramebufferRenderbuffer(GL_FRAMEBUFFER,GL_COLOR_ATTACHMENT0,GL_RENDERBUFFER,color);
 if(glCheckFramebufferStatus(GL_FRAMEBUFFER)!=GL_FRAMEBUFFER_COMPLETE)return 2;
 glViewport(0,0,w,h);
 FILE* shader=fopen("sky.frag","rb");char buf[64000]={0};
 if(!shader||!fread(buf,1,sizeof(buf)-1,shader))return 3;
 const char *src[]={"#version 150\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}",buf};
 GLuint program=glCreateProgram();
 for(int i=0;i<2;i++){
 GLuint sh=glCreateShader(i?GL_FRAGMENT_SHADER:GL_VERTEX_SHADER);
 glShaderSource(sh,1,&src[i],0);glCompileShader(sh);
 GLint success;glGetShaderiv(sh,GL_COMPILE_STATUS,&success);
 if(!success){char log[4096];glGetShaderInfoLog(sh,sizeof log,NULL,log);fprintf(stderr,"%s\n",log);return 4;}
 glAttachShader(program,sh);
 }
 glLinkProgram(program);GLint ok;glGetProgramiv(program,GL_LINK_STATUS,&ok);
 if(!ok)return 5;
 glUseProgram(program);
 #define loc(s) glGetUniformLocation(program,s)
 GLuint textures[2];glGenTextures(2,textures);
 glPixelStorei(GL_UNPACK_ALIGNMENT,1);
 for(int i=0;i<2;i++){
 int width=i?4096:3600;
 FILE* file=fopen(i?"e.raw":"j.raw","rb");size_t bytes=width*width/2*3;
 unsigned char* rgb=malloc(bytes);
 if(!file||fread(rgb,1,bytes,file)!=bytes)return 6;
 glActiveTexture(GL_TEXTURE0+i);glBindTexture(GL_TEXTURE_2D,textures[i]);
 glTexImage2D(GL_TEXTURE_2D,0,GL_RGB8,width,width/2,0,GL_RGB,GL_UNSIGNED_BYTE,rgb);
 glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_WRAP_T,GL_CLAMP_TO_EDGE);
 glTexParameteri(GL_TEXTURE_2D,GL_TEXTURE_MIN_FILTER,GL_LINEAR_MIPMAP_LINEAR);glGenerateMipmap(GL_TEXTURE_2D);
 glUniform1i(loc(i?"eMap":"jMap"),i);glUniform1i(loc(i?"hasE":"hasJ"),1);
 free(rgb);fclose(file);
 }
 glUniform2f(loc("size"),w,h);
 const char* vectors[]={"forward","rightward","upward","j","e","sun","zenith"};
 FILE* values=fopen("values.bin","rb");float data[33];int i=0;
 unsigned char* pixels=malloc(w*h*4);
 while(fread(data,sizeof(float),33,values)==33){
 glUniformMatrix3fv(loc("rotation"),1,GL_FALSE,data);
 for(int k=0;k<7;k++)glUniform3fv(loc(vectors[k]),1,data+9+k*3);
 glUniform1f(loc("lens"),data[30]);glUniform1f(loc("land"),data[31]);glUniform1f(loc("compare"),data[32]);
 glDrawArrays(GL_TRIANGLES,0,3);glReadPixels(0,0,w,h,GL_RGBA,GL_UNSIGNED_BYTE,pixels);
 if(glGetError()!=GL_NO_ERROR)return 7;
 char name[32];snprintf(name,sizeof name,"%d.rgba",i++);FILE* out=fopen(name,"wb");fwrite(pixels,1,w*h*4,out);fclose(out);
 }
 return 0;
}
