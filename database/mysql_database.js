/**
 * 데이터베이스 스키마 로딩
 * mysql의 서버의 계정이 caching_sha2_password를 지원하지 않아서 mysql2를 사용함
 *
 * @date 2026-12-14
 * @author seaguall
 */

var mysql = require('mysql2');

// database 객체에 db, schema, model 모두 추가
var database = {};

// 초기화를 위해 호출하는 함수
database.init = function(app, config) {
    console.log('MySQL 데이터베이스 초기화 중.');

    database.db = mysql.createPool({
        connectionLimit: 10,
        host: config.db_url,
        user: config.db_user,
        password: config.db_password,
        database: config.db_database
    });

    app.set('database', database);

    database.db.getConnection(function(err, connection) {
        if (err) {
            console.error('MySQL 데이터베이스 연결 오류:', err);
            return;
        }

        console.log('MySQL 데이터베이스에 연결되었습니다: ' + config.db_database);
        connection.release();
    });
};

database.close = function() {
    if (!database.db) {
        return Promise.resolve();
    }

    return new Promise(function(resolve, reject) {
        database.db.end(function(err) {
            if (err) {
                reject(err);
                return;
            }
            resolve();
        });
    });
};

// database 객체를 module.exports에 할당
module.exports = database;
