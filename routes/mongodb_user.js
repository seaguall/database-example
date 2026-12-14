/**
 * 사용자 정보 처리 모듈 (MongoDB)
 * 데이터베이스 관련 객체들을 req.app.get('database')로 참조
 *
 * @date 2026-12-14
 * @author seaguall
 */

var utils = require('./user_route_utils');

var isDatabaseReady = function(database) {
	return Boolean(database && database.db && database.UserModel);
};

var login = function(req, res) {
	console.log('user(mongodb_user.js) 모듈 안에 있는 login 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var paramPassword = utils.getParam(req, 'password');

	if (!paramId || typeof paramPassword !== 'string' || paramPassword.length === 0) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'아이디와 비밀번호를 모두 입력해 주세요.',
			'/public/login.html',
			'다시 로그인하기'
		);
		return;
	}

	var database = req.app.get('database');
	if (!isDatabaseReady(database)) {
		utils.sendDbNotConnected(res);
		return;
	}

	authUser(database, paramId, paramPassword, function(err, docs) {
		if (err) {
			console.error('사용자 로그인 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 로그인 중 에러 발생', err.message, '/public/login.html', '다시 로그인하기');
			return;
		}

		if (docs && docs.length > 0) {
			var doc = docs[0]._doc ? docs[0]._doc : docs[0];
			utils.sendHtml(res, 200, utils.renderLoginSuccessHtml(paramId, doc));
		} else {
			utils.sendHtml(
				res,
				200,
				'<h1>로그인 실패</h1>' +
				'<div><p>아이디와 패스워드를 다시 확인하십시오.</p></div>' +
				"<br><br><a href='/public/login.html'>다시 로그인하기</a>"
			);
		}
	});
};

var adduser = function(req, res) {
	console.log('user(mongodb_user.js) 모듈 안에 있는 adduser 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var paramPassword = utils.getParam(req, 'password');
	var paramName = utils.getTrimmedParam(req, 'name');
	var ageResult = utils.parseOptionalAge(utils.getParam(req, 'age'));

	if (!paramId || typeof paramPassword !== 'string' || paramPassword.length === 0) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'아이디와 비밀번호는 필수 입력 항목입니다.',
			'/public/adduser.html',
			'사용자 추가 화면으로 돌아가기'
		);
		return;
	}

	if (!ageResult.valid) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'나이는 0 이상의 정수여야 합니다.',
			'/public/adduser.html',
			'사용자 추가 화면으로 돌아가기'
		);
		return;
	}

	var database = req.app.get('database');
	if (!isDatabaseReady(database)) {
		utils.sendDbNotConnected(res);
		return;
	}

	addUser(database, paramId, paramPassword, paramName, ageResult.value, function(err, addedUser) {
		if (err) {
			console.error('사용자 추가 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 추가 중 에러 발생', err.message, '/public/adduser.html', '사용자 추가 화면으로 돌아가기');
			return;
		}

		if (addedUser) {
			utils.sendHtml(
				res,
				200,
				'<h2>사용자 추가 성공</h2>' +
				'<div><p>사용자 아이디 : ' + utils.escapeHtml(paramId) + '</p></div>' +
				'<div><p>사용자 이름 : ' + utils.escapeHtml(paramName) + '</p></div>' +
				'<div><p>사용자 나이 : ' + utils.escapeHtml(ageResult.value) + '</p></div>' +
				"<br><br><a href='/public/login.html'>다시 로그인하기</a>" +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>"
			);
		} else {
			utils.sendHtml(res, 503, '<h2>사용자 추가 실패</h2>');
		}
	});
};

var listuser = function(req, res) {
	console.log('user(mongodb_user.js) 모듈 안에 있는 listuser 호출됨.');

	var database = req.app.get('database');
	if (!isDatabaseReady(database)) {
		utils.sendDbNotConnected(res);
		return;
	}

	database.UserModel.findAll(function(err, results) {
		if (err) {
			console.error('사용자 리스트 조회 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 리스트 조회 중 에러 발생', err.message);
			return;
		}

		if (results) {
			var users = results.map(function(item) {
				var doc = item._doc ? item._doc : item;
				return {
					id: doc.id,
					name: doc.name,
					age: doc.age
				};
			});
			utils.sendHtml(res, 200, utils.renderUserListHtml(users));
		} else {
			utils.sendHtml(res, 500, '<h2>사용자 리스트 조회 실패</h2>');
		}
	});
};

var updateuser = function(req, res) {
	console.log('/process/updateuser (mongodb_user.js) 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var rawName = utils.getParam(req, 'name');
	var paramName = rawName == null ? '' : String(rawName).trim();
	var ageResult = utils.parseOptionalAge(utils.getParam(req, 'age'));

	if (!paramId) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'수정할 사용자 아이디를 입력해 주세요.',
			'/public/listuser.html',
			'사용자 리스트'
		);
		return;
	}

	if (!ageResult.valid) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'나이는 0 이상의 정수여야 합니다.',
			utils.buildUpdateUrl(paramId, paramName, ''),
			'수정 화면으로 돌아가기'
		);
		return;
	}

	var database = req.app.get('database');
	if (!isDatabaseReady(database)) {
		utils.sendDbNotConnected(res);
		return;
	}

	updateUser(database, paramId, paramName || null, ageResult.value, function(err, result) {
		if (err) {
			console.error('사용자 수정 중 오류 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 수정 중 오류 발생', err.message);
			return;
		}

		if (result && result.matchedCount > 0) {
			utils.sendHtml(
				res,
				200,
				'<h2>사용자 수정 성공</h2>' +
				"<br><br><a href='/public/login.html'>로그인하기</a>" +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>"
			);
		} else {
			utils.sendHtml(
				res,
				404,
				'<h2>수정할 사용자를 찾을 수 없습니다.</h2>' +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>"
			);
		}
	});
};

var deleteuser = function(req, res) {
	console.log('/process/deleteuser (mongodb_user.js) 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	if (!paramId) {
		utils.sendErrorHtml(
			res,
			400,
			'입력 오류',
			'삭제할 사용자 아이디를 입력해 주세요.',
			'/public/deleteuser.html',
			'사용자 삭제 화면으로 돌아가기'
		);
		return;
	}

	var database = req.app.get('database');
	if (!isDatabaseReady(database)) {
		utils.sendDbNotConnected(res);
		return;
	}

	deleteUser(database, paramId, function(err, result) {
		if (err) {
			console.error('사용자 삭제 중 오류 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 삭제 중 오류 발생', err.message, '/public/deleteuser.html', '사용자 삭제 화면으로 돌아가기');
			return;
		}

		if (result && result.deletedCount > 0) {
			utils.sendHtml(
				res,
				200,
				'<h2>사용자 삭제 성공</h2>' +
				'<div><p>삭제된 사용자 아이디 : ' + utils.escapeHtml(paramId) + '</p></div>' +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>" +
				"<br><br><a href='/public/adduser.html'>사용자 추가</a>" +
				"<br><br><a href='/public/login.html'>로그인하기</a>"
			);
		} else {
			utils.sendHtml(
				res,
				404,
				'<h2>삭제할 사용자를 찾을 수 없습니다.</h2>' +
				"<br><br><a href='/public/listuser.html'>사용자 리스트</a>" +
				"<br><br><a href='/public/deleteuser.html'>다시 시도하기</a>"
			);
		}
	});
};

// 사용자를 인증하는 함수 : 아이디로 먼저 찾고 비밀번호를 그 다음에 비교하도록 함
var authUser = function(database, id, password, callback) {
	console.log('authUser 호출됨.');

	database.UserModel.findById(id, function(err, results) {
		if (err) {
			callback(err, null);
			return;
		}

		if (results && results.length > 0) {
			var doc = results[0]._doc ? results[0]._doc : results[0];
			var user = new database.UserModel({ id: id });
			var authenticated = user.authenticate(password, doc.salt, doc.hashed_password);
			if (authenticated) {
				callback(null, results);
			} else {
				callback(null, null);
			}
		} else {
			callback(null, null);
		}
	});
};

// 사용자를 등록하는 함수
var addUser = function(database, id, password, name, age, callback) {
	console.log('addUser 호출됨 : ' + id + ', ' + name + ', ' + age);

	var userData = { id: id, password: password, name: name };
	if (age !== null && age !== undefined) {
		userData.age = age;
	}

	var user = new database.UserModel(userData);
	user.save()
		.then(function(addedUser) {
			console.log('사용자 데이터 추가함.');
			callback(null, addedUser);
		})
		.catch(function(err) {
			callback(err, null);
		});
};

// 사용자 정보를 수정하는 함수
var updateUser = function(database, id, name, age, callback) {
	console.log('updateUser 호출됨 : ' + id);

	var updateFields = {
		name: name,
		age: age,
		updated_at: new Date()
	};

	if (typeof database.UserModel.updateById === 'function') {
		database.UserModel.updateById(id, updateFields, callback);
		return;
	}

	database.UserModel.updateOne({ id: id }, { $set: updateFields })
		.then(function(result) {
			callback(null, result);
		})
		.catch(function(err) {
			callback(err, null);
		});
};

// 사용자를 삭제하는 함수
var deleteUser = function(database, id, callback) {
	console.log('deleteUser 호출됨 : ' + id);

	if (typeof database.UserModel.deleteById === 'function') {
		database.UserModel.deleteById(id, callback);
		return;
	}

	database.UserModel.deleteOne({ id: id })
		.then(function(result) {
			callback(null, result);
		})
		.catch(function(err) {
			callback(err, null);
		});
};

module.exports.login = login;
module.exports.adduser = adduser;
module.exports.listuser = listuser;
module.exports.updateuser = updateuser;
module.exports.deleteuser = deleteuser;
