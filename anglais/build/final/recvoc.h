/* ScummVM - Graphic Adventure Engine
 *
 * ScummVM is the legal property of its developers, whose names
 * are too numerous to list here. Please refer to the COPYRIGHT
 * file distributed with this source distribution.
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with this program.  If not, see <http://www.gnu.org/licenses/>.
 *
 */

#ifndef GOB_RECVOC_H
#define GOB_RECVOC_H

#include "common/array.h"
#include "common/hashmap.h"
#include "common/list.h"
#include "common/str.h"

namespace Gob {

/**
 * Speech recognition of Adibou 2 "Initiation à l'anglais" (IBM ViaVoice through "RecVoc" in the
 * original). The scripts poll a queue of messages: 104/103 mic on/off, 13 listening, 117 audio
 * level, 175 recognized words, 15 not understood. In the browser, JavaScript (globalThis.recvoc)
 * records, transcribes and matches the speech, and fills the queue. Elsewhere there is no
 * recognizer: machine() returns 1, the Mac "click and record" mode of the scripts.
 */
class RecVoc {
public:
	/**
	 * 0 = PC (speech recognition), 1 = Mac (click and record). While the browser still asks for
	 * the microphone, the answer is 0, or 1 when final: the scripts read it again when they connect.
	 */
	int32 machine(bool final);
	bool loadGrammar(const Common::String &id, const Common::String &path);
	void freeGrammar(const Common::String &id);
	void micOn();
	void micOff();
	void flush();

	/** Dequeue a message. Returns its handle, or 0 if the queue is empty. */
	uint32 poll(int32 &code, int32 &size);
	const Common::Array<byte> *data(uint32 handle) const;
	void release(uint32 handle);

private:
	struct Message {
		int32 code;
		Common::Array<byte> data;
	};

	Common::List<Message> _pending;
	Common::HashMap<uint32, Message> _live;
	uint32 _nextHandle = 1;
};

} // End of namespace Gob

#endif // GOB_RECVOC_H
