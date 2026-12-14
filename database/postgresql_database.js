/**
 * 데이터베이스 스키마 로딩
 * 기본 파일이며 개발자 수정 필요없음
 *
 * @date 2026-12-14
 * @author seaguall
 */

var pg = require('pg');

// database 객체에 db, schema, model 모두 추가
var database = {};

// 초기화를 위해 호출하는 함수
database.init = function(app, config) {
    console.log('PostgreSQL 데이터베이스 초기화 중.');

    database.db = new pg.Pool({
        host: config.db_url,
        port: config.db_port,
        user: config.db_user,
        password: config.db_password,
        database: config.db_database
    });

    app.set('database', database);

    database.db.connect(function(err, client, release) {
        if (err) {
            console.error('PostgreSQL 데이터베이스 연결 오류:', err);
            return;
        }

        console.log('PostgreSQL 데이터베이스에 연결되었습니다: ' + config.db_database);
        release();
    });
};

database.close = function() {
    if (!database.db) {
        return Promise.resolve();
    }

    return database.db.end();
};

// database 객체를 module.exports에 할당
module.exports = database;