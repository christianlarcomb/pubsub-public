// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Creating necessary collections
// - In the future do NOT cap collections (done?)!
// !- Capped at 5mb
// !- Capped at 100 Documents (cards) 
db = db.getSiblingDB('PubSub_MDB')
print("Active DB is now: " + db.getName())
db.createCollection("Cards" /*, { capped: false, size: 5242880, max: 100 } */);
db.createCollection("Users" /*, { capped: false, size: 5242880, max: 100 } */);
db.createCollection("Reports" /*, { capped: false, size: 5242880, max: 100 } */);
db.createCollection("Calls" /*, { capped: false, size: 5242880, max: 100 } */);
db.createCollection("Team" /*, { capped: false, size: 5242880, max: 100 } */);
db.createCollection("AppInviteCodeSets" /*, { capped: false, size: 5242880, max: 100 } */);
