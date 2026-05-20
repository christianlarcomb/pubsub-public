// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import { createContext, useContext } from 'react'

export const NavigatorContext = createContext()

export const useNavigator = () => useContext(NavigatorContext)
