// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

// Configuring the replica sets.
// IMPORTANT:
// - Use the docker service/container hostname, not localhost.
// - If we advertise localhost, other containers (e.g., MDBIN) will try to connect to *their own* localhost and fail server selection.
const existingCfg = db.getSiblingDB("local").system.replset.findOne();
if (existingCfg) {
  print("Replica set already configured; skipping rs.initiate().");
} else {
  rs.initiate({ _id : "rs0", members: [ { _id: 0, host:  "mdb:43080" } ] });
  print("Replica set initiated with host mdb:43080.");
}
