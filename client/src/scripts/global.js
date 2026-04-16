// Copyright (C) 2022-2026 PubSub Global Inc. All rights reserved.
// Created by: Christian Larcomb
// This file is part of PubSub and is licensed under the GNU AGPLv3.
// See the LICENSE file in the root directory or <https://www.gnu.org/licenses/>.

import Long from 'long'

/* Username Requirements
  > username is 1-20 characters
  > no _ or . at the beginning
  > no __ or _. or ._ or .. insides
  > allowed characters a-z,A-Z,0-9,._
  > no _ or . at the end
  Possible Alternative: ^(?=[a-zA-Z0-9._]{1,20}$)(?!.*[_.]{2})[^_.].*[^_.]$
 */
export const usernameRegex = /^(?=.{1,20}$)(?![_.])(?!.*[_.]{2})[a-zA-Z0-9._]+(?<![_.])$/

/* Email Requirements
  > Must contain an @ and . for domain and type
*/
export const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*$/

/* Phone Requirements
  > Must be
*/
export const phoneRegex = /^\(?(\d{3})\)?[- ]?(\d{3})[- ]?(\d{4})$/

/* Password Requirements
  > Min 6 characters
  > At least 1 uppercase
  > At least 1 lowercase
  > 1 number
  > 1 special character
*/
export const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{6,}$/

/* Tag Requirements
  > 4 characters in length
  > only 0 through 9 for numbers
 */
export const tagRegex = /^[0-9]{1,4}$/

export function checkEmailWithRegex (text) {
  const match = text.match(emailRegex)
  return match !== null
}

export function checkPhoneWithRegex (number) {
  const match = number.match(phoneRegex)
  return match !== null
}

export function checkUsernameWithRegex (username) {
  const match = username.match(usernameRegex)
  return match !== null
}

export function checkTagWithRegex (tag) {
  const match = tag.match(tagRegex)
  return match !== null
}

export function checkPasswordWithRegex (password) {
  const match = password.match(passwordRegex)
  return match !== null
}

export function getDateAndTimeAsString () {
  return new Date().toLocaleString('en-US', { timeZone: 'America/New_York' })
}

export const humanReadableIdConvert = (idObj) => {
  let idRaw = idObj
  if (typeof idRaw === 'object') { idRaw = new Long(idRaw.low, idRaw.high, idRaw.unsigned).toString() }
  return String(idRaw)
}

export const compressImage = async (file, quality = 0.7, maxWidth = 800) => {
  const reader = new FileReader()

  const dataUrl = await new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result)
    reader.onerror = (error) => reject(error)
    reader.readAsDataURL(file)
  })

  const img = new Image()
  img.src = dataUrl

  await new Promise(resolve => (img.onload = resolve)) // wait for image to load

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')

  let width = img.width
  let height = img.height

  if (width > maxWidth) {
    height *= maxWidth / width
    width = maxWidth
  }

  canvas.width = width
  canvas.height = height
  ctx.drawImage(img, 0, 0, width, height)

  const compressedBlob = await new Promise(resolve =>
    canvas.toBlob(blob => resolve(blob), file.type, quality)
  )

  // return a new file object, preserving the original file properties
  return new File([compressedBlob], file.name, {
    type: file.type,
    lastModified: file.lastModified
  })
}

export function clearLocalStorage () {
  localStorage.clear()
}
