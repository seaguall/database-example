
/**
 * 설정 파일
 * postgreSQL은 Schema를 정의하지 않고, 테이블을 직접 생성하여 사용하므로 db_schemas 항목이 필요 없음
 * 
 * @date 2026-12-14
 * @author seaguall
 */

module.exports = {
	server_port: 3000,
	db_url: 'localhost',
    db_port: 5432,
    db_user: 'opsonin',
    db_password: 'a2shiteru@ju',
    db_database: 'opsonin',
	route_info: [
	    //===== User =====//
	    {file:'../routes/postgresql_user', path:'/process/login', method:'login', type:'post'}					// user.login 
	    ,{file:'../routes/postgresql_user', path:'/process/adduser', method:'adduser', type:'post'}				// user.adduser 
	    ,{file:'../routes/postgresql_user', path:'/process/listuser', method:'listuser', type:'post'}			// user.listuser 
		,{file:'../routes/postgresql_user', path:'/process/updateuser', method:'updateuser', type:'post'}		// user.updateuser 
		,{file:'../routes/postgresql_user', path:'/process/deleteuser', method:'deleteuser', type:'post'}		// user.deleteuser 
	]
}