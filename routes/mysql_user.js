/**
 * 사용자 정보 처리 모듈 (MySQL)
 * 데이터베이스 관련 객체들을 req.app.get('database')로 참조
 *
 * HMAC-SHA1 비밀번호 검증 방식 추가
 * 사용자마다 임의 salt를 생성하고, salt와 비밀번호를 조합하여 해시를 생성.
 * 즉, 임의 salt와 hashed_password만 저장하고, 로그인 때 해시를 상수 시간 비교한다.
 * 새 테이블도 해시 컬럼을 사용한다. 기존 테이블은 password 컬럼을 제거하고, salt와 hashed_password 컬럼을 추가한다.
 *
 * @date 2026-12-14
 * @author seaguall
 */

var crypto = require('crypto');
var utils = require('./user_route_utils');

var usersTablePool = null;
var usersTableReady = null;

var queryDatabase = function(database, sql, params) {
	return new Promise(function(resolve, reject) {
		var callback = function(err, result) {
			if (err) {
				reject(err);
				return;
			}
			resolve(result);
		};

		if (typeof params === 'undefined') {
			database.db.query(sql, callback);
		} else {
			database.db.query(sql, params, callback);
		}
	});
};

var hashPassword = function(password, salt) {
	return crypto.createHmac('sha1', salt).update(password, 'utf8').digest('hex');
};

var ensureUsersTable = function(database) {
	if (usersTablePool === database.db && usersTableReady) {
		return usersTableReady;
	}

	usersTablePool = database.db;
	usersTableReady = (async function() {
		await queryDatabase(database, `CREATE TABLE IF NOT EXISTS users (
			id VARCHAR(255) NOT NULL PRIMARY KEY,
			name VARCHAR(255),
			age INT,
			salt VARCHAR(64) NOT NULL,
			hashed_password CHAR(40) NOT NULL
		)`);

		var columns = await queryDatabase(database, 'SHOW COLUMNS FROM users');
		var columnNames = new Set(columns.map(function(column) {
			return column.Field;
		}));

		if (!columnNames.has('salt')) {
			await queryDatabase(database, 'ALTER TABLE users ADD COLUMN salt VARCHAR(64) NULL');
		}
		if (!columnNames.has('hashed_password')) {
			await queryDatabase(database, 'ALTER TABLE users ADD COLUMN hashed_password CHAR(40) NULL');
		}

		if (columnNames.has('password')) {
			var legacyUsers = await queryDatabase(
				database,
				'SELECT id, password, salt, hashed_password FROM users'
			);

			for (var i = 0; i < legacyUsers.length; i++) {
				var legacyUser = legacyUsers[i];
				if (legacyUser.salt && legacyUser.hashed_password) {
					continue;
				}
				if (legacyUser.password == null) {
					throw new Error('기존 사용자의 비밀번호를 해시로 이전할 수 없습니다: ' + legacyUser.id);
				}

				var salt = crypto.randomBytes(16).toString('hex');
				var hashedPassword = hashPassword(String(legacyUser.password), salt);
				await queryDatabase(
					database,
					'UPDATE users SET salt = ?, hashed_password = ? WHERE id = ?',
					[salt, hashedPassword, legacyUser.id]
				);
			}

			await queryDatabase(
				database,
				'ALTER TABLE users MODIFY salt VARCHAR(64) NOT NULL, MODIFY hashed_password CHAR(40) NOT NULL, DROP COLUMN password'
			);
		} else {
			var incompleteUsers = await queryDatabase(
				database,
				'SELECT COUNT(*) AS count FROM users WHERE salt IS NULL OR hashed_password IS NULL'
			);
			if (incompleteUsers[0].count > 0) {
				throw new Error('비밀번호 salt 또는 해시가 없는 사용자 데이터가 있습니다.');
			}
		}
	})().catch(function(err) {
		usersTablePool = null;
		usersTableReady = null;
		throw err;
	});

	return usersTableReady;
};

var login = function(req, res) {
	console.log('user(mysql_user.js) 모듈 안에 있는 login 호출됨.');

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
	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'SELECT id, name, age, salt, hashed_password FROM users WHERE id = ?',
				[paramId]
			);
		})
		.then(function(rows) {
			var user = rows[0];
			var suppliedHash = user && user.salt
				? hashPassword(String(paramPassword || ''), user.salt)
				: '';
			var storedHash = user && user.hashed_password;
			var isAuthenticated = typeof storedHash === 'string' &&
				/^[a-f0-9]{40}$/i.test(storedHash) &&
				/^[a-f0-9]{40}$/i.test(suppliedHash) &&
				crypto.timingSafeEqual(
					Buffer.from(suppliedHash, 'hex'),
					Buffer.from(storedHash, 'hex')
				);

			if (isAuthenticated) {
				utils.sendHtml(res, 200, utils.renderLoginSuccessHtml(paramId, user));
			} else {
				utils.sendHtml(
					res,
					200,
					'<h1>로그인 실패</h1>' +
					'<div><p>아이디와 패스워드를 다시 확인하십시오.</p></div>' +
					"<br><br><a href='/public/login.html'>다시 로그인하기</a>"
				);
			}
		})
		.catch(function(err) {
			console.error('사용자 로그인 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 로그인 중 에러 발생', err.message, '/public/login.html', '다시 로그인하기');
		});
};

var adduser = function(req, res) {
	console.log('user(mysql_user.js) 모듈 안에 있는 adduser 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var paramPassword = utils.getParam(req, 'password');
	var rawName = utils.getParam(req, 'name');
	var paramName = rawName == null || String(rawName).trim() === '' ? null : String(rawName).trim();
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

	console.log('사용자 추가 요청 아이디 : ' + paramId);

	var database = req.app.get('database');
	if (!database || !database.db) {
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
	console.log('user(mysql_user.js) 모듈 안에 있는 listuser 호출됨.');

	var database = req.app.get('database');
	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(database, 'SELECT id, name, age FROM users ORDER BY id');
		})
		.then(function(rows) {
			utils.sendHtml(res, 200, utils.renderUserListHtml(rows));
		})
		.catch(function(err) {
			console.error('사용자 리스트 조회 중 에러 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 리스트 조회 중 에러 발생', err.message);
		});
};

// 사용자 정보 업데이트 하는 함수
var updateuser = function(req, res) {
	console.log('/process/updateuser 호출됨.');

	var paramId = utils.getTrimmedParam(req, 'id');
	var rawName = utils.getParam(req, 'name');
	var paramName = rawName == null || String(rawName).trim() === '' ? null : String(rawName).trim();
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
	console.log('사용자 수정 요청 아이디 : ' + paramId);

	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	updateUser(database, paramId, paramName, ageResult.value, function(err, result) {
		if (err) {
			console.error('사용자 수정 중 오류 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 수정 중 오류 발생', err.message);
			return;
		}

		if (result && result.affectedRows > 0) {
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

// 사용자 삭제하는 함수
var deleteuser = function(req, res) {
	console.log('/process/deleteuser (mysql_user.js) 호출됨.');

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
	console.log('사용자 삭제 요청 아이디 : ' + paramId);

	if (!database || !database.db) {
		utils.sendDbNotConnected(res);
		return;
	}

	deleteUser(database, paramId, function(err, result) {
		if (err) {
			console.error('사용자 삭제 중 오류 발생 : ' + err.stack);
			utils.sendErrorHtml(res, 500, '사용자 삭제 중 오류 발생', err.message, '/public/deleteuser.html', '사용자 삭제 화면으로 돌아가기');
			return;
		}

		if (result && result.affectedRows > 0) {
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

// 사용자를 등록하는 함수(테이블이 존재하지 않으면 테이블을 생성하고 등록)
var addUser = function(database, id, password, name, age, callback) {
	console.log('addUser 호출됨 : ' + id + ', ' + name + ', ' + age);

	var salt = crypto.randomBytes(16).toString('hex');
	var hashedPassword = hashPassword(String(password), salt);

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'INSERT INTO users (id, name, age, salt, hashed_password) VALUES (?, ?, ?, ?, ?)',
				[id, name, age, salt, hashedPassword]
			);
		})
		.then(
			function(result) {
				callback(null, result);
			},
			function(err) {
				callback(err, null);
			}
		);
};

// 사용자 정보를 수정하는 함수
var updateUser = function(database, id, name, age, callback) {
	console.log('updateUser 호출됨 : ' + id);

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'UPDATE users SET name = ?, age = ? WHERE id = ?',
				[name, age, id]
			);
		})
		.then(function(result) {
			if (result.affectedRows > 0) {
				callback(null, result);
				return;
			}

			return queryDatabase(database, 'SELECT id FROM users WHERE id = ?', [id])
				.then(function(rows) {
					callback(null, { affectedRows: rows.length });
				});
		})
		.catch(function(err) {
			callback(err, null);
		});
};

// 사용자를 삭제하는 함수
var deleteUser = function(database, id, callback) {
	console.log('deleteUser 호출됨 : ' + id);

	ensureUsersTable(database)
		.then(function() {
			return queryDatabase(
				database,
				'DELETE FROM users WHERE id = ?',
				[id]
			);
		})
		.then(
			function(result) {
				callback(null, result);
			},
			function(err) {
				callback(err, null);
			}
		);
};

module.exports.login = login;
module.exports.adduser = adduser;
module.exports.listuser = listuser;
module.exports.updateuser = updateuser;
module.exports.deleteuser = deleteuser;
