/**
 * 데이터베이스 스키마 로딩
 * 기본 파일이며 개발자 수정 필요없음
 *
 * @date 2026-12-14
 * @author seaguall
 */

var mongoose = require('mongoose');

// database 객체에 db, schema, model 모두 추가
var database = {};
var isClosing = false;
var listenersRegistered = false;

// 초기화를 위해 호출하는 함수
database.init = function(app, config) {
    console.log('init() 호출됨.');
    isClosing = false;

    database.db = mongoose.connection;

    if (!listenersRegistered) {
        listenersRegistered = true;

        database.db.on('error', console.error.bind(console, 'mongoose connection error.'));
        database.db.on('open', function () {
            console.log('데이터베이스에 연결되었습니다. : ' + config.db_url);

            // config에 등록된 스키마 및 모델 객체 생성
            createSchema(app, config);
        });
        database.db.on('disconnected', function () {
            if (!isClosing) {
                console.log('데이터베이스 연결이 끊어졌습니다. 재연결을 시도합니다.');
                connect(config);
            }
        });
    }

    connect(config);
};

// 데이터베이스에 연결
function connect(config) {
    console.log('connect() 호출됨.');

    // 데이터베이스 연결 : config의 설정 사용
    mongoose.Promise = global.Promise;  // mongoose의 Promise 객체는 global의 Promise 객체 사용하도록 함
    mongoose.connect(config.db_url).catch(function(err) {
        console.error('MongoDB 데이터베이스 연결 오류:', err);
    });
}

// config에 정의된 스키마 및 모델 객체 생성
function createSchema(app, config) {
    var schemaLen = config.db_schemas.length;
    console.log('설정에 정의된 스키마의 수 : %d', schemaLen);

    for (var i = 0; i < schemaLen; i++) {
        var curItem = config.db_schemas[i];

        // 모듈 파일에서 모듈 불러온 후 createSchema() 함수 호출하기
        var curSchema = require(curItem.file).createSchema(mongoose);
        console.log('%s 모듈을 불러들인 후 스키마 정의함.', curItem.file);

        // User 모델 정의 (재연결 시 중복 정의 방지)
        var curModel = mongoose.models[curItem.collection]
            ? mongoose.model(curItem.collection)
            : mongoose.model(curItem.collection, curSchema);
        console.log('%s 컬렉션을 위해 모델 정의함.', curItem.collection);

        // database 객체에 속성으로 추가
        database[curItem.schemaName] = curSchema;
        database[curItem.modelName] = curModel;
        console.log('스키마 이름 [%s], 모델 이름 [%s] 이 database 객체의 속성으로 추가됨.', curItem.schemaName, curItem.modelName);
    }

    app.set('database', database);
    console.log('database 객체가 app 객체의 속성으로 추가됨.');
}

database.close = function() {
    isClosing = true;
    return mongoose.disconnect();
};
 

// database 객체를 module.exports에 할당
module.exports = database;
