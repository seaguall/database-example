# dababase-example

1. MongoDB, MySQL, postgreSQL로 데이터베이스에 데이터를 저장,수정,조회하기
2. 파라미터( mongodb / mysql / postgresql ) 에 따라 해당 데이터베이스를 조작한다.
3. 비밀번호는 암호화하여 저장한다.

git clone으로 GitHub 원격저장소 내용 복제하기

```sh
> git clone https://github.com/seaguall/database-example.git
> cd database-example
> git log --oneline
> git remote show origin
```

# 프로그램 실행

## app.js에서 데이터베이스 선택

```sh
> node app.js mongodb
> node app.js mysql
> node app.js postgresql
```

파라미터를 생략하면 PostgreSQL로 실행됩니다.

1. 웹브라우저에서 로그인

```sh
http://localhost:3000/public/login.html
```

2. 웹브라우저에서 사용자 추가

```sh
http://localhost:3000/public/adduser.html
```



# 참고 :

## * mongoose

Elegant MongoDB object modeling for Node.js

* mongoose 홈페이지 : [Go](https://mongoosejs.com)
* read the docs : [See](https://mongoosejs.com/docs/guide.html)
