# 使用 nginx 作为基础镜像
FROM nginx:alpine

# 镜像信息
LABEL maintainer="hahaguo"
LABEL description="错题小怪兽 - 小学生趣味错题本（把错题变成小怪兽，艾宾浩斯记忆曲线复习）"
LABEL org.opencontainers.image.title="reviewnb"
LABEL org.opencontainers.image.description="错题小怪兽 - 小学生趣味错题本"

# 删除 nginx 默认页面
RUN rm -rf /usr/share/nginx/html/*

# 复制网页文件
COPY index.html /usr/share/nginx/html/
COPY manifest.json /usr/share/nginx/html/
COPY service-worker.js /usr/share/nginx/html/
COPY css/ /usr/share/nginx/html/css/
COPY js/ /usr/share/nginx/html/js/
COPY icons/ /usr/share/nginx/html/icons/

# 复制自定义 nginx 配置（gzip / 缓存策略 / 安全响应头）
COPY nginx.conf /etc/nginx/conf.d/default.conf

# 设置工作目录
WORKDIR /usr/share/nginx/html

# 暴露 80 端口
EXPOSE 80

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget --quiet --tries=1 --spider http://localhost/ || exit 1

# 启动 nginx
CMD ["nginx", "-g", "daemon off;"]
