Third party software in the Quiddler ScoreSheet image

The app's own dependencies, the code Next.js vendors and the Geist fonts are
listed with their license texts in /app/public/third-party-licenses.txt.
The running app serves the same file at /third-party-licenses.txt.

The image is built on the official node:alpine image. alpine-packages.txt
lists the Alpine packages in this build with their declared licenses. Their
source is at https://gitlab.alpinelinux.org/alpine/aports. The other files in
this folder are the texts of the licenses those packages declare.

Node.js, npm and Yarn keep their own license files under /usr/local and /opt.
