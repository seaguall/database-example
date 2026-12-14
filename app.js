/**
 * PostgreSQL / MySQL / MongoDB 데이터베이스 사용하기
 * 
 * 파라미터(PostgreSQL, MySQL, MongoDB)에 따라 해당 데이터베이스 다루기
 * 
 *
 * 웹브라우저에서 아래 주소의 페이지를 열고 웹페이지에서 요청
 *    http://localhost:3000/public/login.html
 *    http://localhost:3000/public/adduser.html
 *    http://localhost:3000/public/listuser.html
 *
 * @date 2026-12-14
 * @author seaguall
 */

var databaseType = typeof process.argv[2] === 'undefined'
    ? 'postgresql'
    : process.argv[2].trim().toLowerCase();

if (databaseType === 'mongo') {
    databaseType = 'mongodb';
} else if (databaseType === 'postgres') {
    databaseType = 'postgresql';
}

if (process.argv.length > 3) {
    console.error('사용법: node app.js [mongo|mysql|postgresql]');
    process.exitCode = 1;
    return;
}

if (databaseType === 'mongodb') {
    console.log('MongoDB 앱을 시작합니다.');
} else if (databaseType === 'mysql') {
    console.log('MySQL 앱을 시작합니다.');
} else if (databaseType === 'postgresql') {
    console.log('PostgreSQL 앱을 시작합니다.');
} else {
    console.error('지원하지 않는 데이터베이스입니다: ' + databaseType);
    console.error('사용법: node app.js [mongo|mysql|postgresql]');
    process.exitCode = 1;
    return;
}

// 익스프레스 기본 모듈 불러오기
var express = require('express'), http = require('http'), path = require('path');

// Express 미들웨어 불러오기
var bodyParser = require('body-parser');
var cookieParser = require('cookie-parser');
var static = require('serve-static');

// 에러 핸들러 모듈 사용
var expressErrorHandler = require('express-error-handler');

// Session 미들웨어 불러오기
var expressSession = require('express-session');

// 익스프레스 객체 생성
var app = express();

// body-parser를 이용해 application/json 파싱
app.use(bodyParser.json());
// body-parser를 이용해 application/x-www-form-urlencoded 파싱
app.use(bodyParser.urlencoded({ extended: false }));

// public 폴더를 static으로 오픈
app.use('/public', static(path.join(__dirname, 'public')));
app.use(static(path.join(__dirname, 'public')));

// cookie-parser 설정
app.use(cookieParser());

app.use(expressSession({
  secret: 'my_key',
  resave: true,
  saveUninitialized: true
}));

var config = "";
var database = "";
var route_loader = "";

// databaseType에 따라 데이터베이스 모듈을 불러옴
if (databaseType == 'postgresql') {
  // PostgreSQL 설정
  // 모듈로 분리한 설정 파일 불러오기
  config = require('./config/postgresql_config.js');

  // 모듈로 분리한 데이터베이스 파일 불러오기
  database = require('./database/postgresql_database.js');

  // 모듈로 분리한 라우팅 파일 불러오기
  route_loader = require('./routes/postgresql_route_loader.js');

} else if (databaseType == 'mongodb') {
  // MongoDB 설정
  // 모듈로 분리한 설정 파일 불러오기
  config = require('./config/mongodb_config.js');

  // 모듈로 분리한 데이터베이스 파일 불러오기
  database = require('./database/mongodb_database.js');

  // 모듈로 분리한 라우팅 파일 불러오기
  route_loader = require('./routes/mongodb_route_loader.js');
  
} else if (databaseType == 'mysql') {
  // MySQL 설정
  // 모듈로 분리한 설정 파일 불러오기
  config = require('./config/mysql_config.js');

  // 모듈로 분리한 데이터베이스 파일 불러오기
  database = require('./database/mysql_database.js');

  // 모듈로 분리한 라우팅 파일 불러오기
  route_loader = require('./routes/mysql_route_loader');
}

// 라우팅 정보를 읽어들여 라우팅 설정
route_loader.init(app, express.Router());


// 404 에러 페이지 처리
var errorHandlerInstance = expressErrorHandler({
  static: {
    '404': './public/404.html'
  }
});
app.use(expressErrorHandler.httpError(404));
app.use(errorHandlerInstance);

//=== 서버 시작 ===//

// 기본 속성 설정
app.set('port', process.env.PORT || config.server_port || 3000);

// 서버 시작
var server = http.createServer(app).listen(app.get('port'), function() {
    console.log('Express server listening on port ' + app.get('port'));

    // 데이터베이스 연결
    database.init(app, config);
});

// 프로세스 종료 시에 데이터베이스 연결 해제
function shutdown() {
    console.log("프로세스가 종료됩니다.");
    server.close(function(err) {
        if (err) {
            console.error('Express 서버 종료 중 에러가 발생했습니다.', err);
        }
        if (database && typeof database.close === 'function') {
            database.close()
                .catch(function(closeErr) {
                    console.error('데이터베이스 연결 종료 중 에러가 발생했습니다.', closeErr);
                })
                .finally(function() {
                    process.exit(err ? 1 : 0);
                });
        } else {
            process.exit(err ? 1 : 0);
        }
    });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

app.on('close', function() {
    console.log("Express 서버 객체가 종료됩니다.");
    if (database && typeof database.close === 'function') {
        database.close().catch(function(closeErr) {
            console.error('데이터베이스 연결 종료 중 에러가 발생했습니다.', closeErr);
        });
    }
});