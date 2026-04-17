// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// WARNING: THESE VARIABLES ARE **NOT** DIRECTLY REPLACED WITHIN THE PIPELINE. THE PIPELINE OVERRIDES THE ENV FILE
//          SPECIFIC TO THIS NODE AND THEN THE INIT SCRIPTS LEVERAGE SAID ENV. TRACK THE ENV FILE FOR VAR NAMES.
const DB_ADMIN_PASS     = "${DB_ADMIN_PASS}" || "REPLACE";
const DB_APPACCESS_PASS = "${DB_APPACCESS_PASS}" || "REPLACE";

// Configure Admin
db = db.getSiblingDB('admin')
print("Active DB is now: " + db.getName())
// Prevent MongoDB from collecting anonymous analytical data
disableTelemetry();
db.createUser({ user: "dbAdmin", pwd: DB_ADMIN_PASS, roles: [ { role: "userAdminAnyDatabase", db: "admin" }, { role: "readWriteAnyDatabase", db: "admin" }, { role: "readWrite", db: "config" }, "clusterAdmin" ] });

// Configure PubSub DB Access
db = db.getSiblingDB('PubSub_MDB')
print("Active DB is now: " + db.getName())
// Prevent MongoDB from collecting anonymous analytical data
disableTelemetry();
db.createUser({ user: "appAccess", pwd: DB_APPACCESS_PASS, roles: [ { role: "readWrite", db: "PubSub_MDB" }, { role: "dbAdmin", db: "PubSub_MDB" }] });
