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

#define FORBIDDEN_SYMBOL_EXCEPTION_FILE // <emscripten.h> declares FILE

#include "common/endian.h"
#include "common/file.h"
#include "common/util.h"
#include "common/textconsole.h"

#include "gob/recvoc.h"

#ifdef __EMSCRIPTEN__
#include <emscripten.h>

// The recognizer is globalThis.recvoc (config/recvoc.js in the web app). Without it: click mode.
EM_JS(int, recvocJsMachine, (int final), {
	return globalThis.recvoc ? globalThis.recvoc.machine(!!final) : 1;
});
EM_JS(void, recvocJsGrammar, (const char *id, const char *text), {
	if (globalThis.recvoc) globalThis.recvoc.grammar(UTF8ToString(id), UTF8ToString(text));
});
EM_JS(void, recvocJsFree, (const char *id), {
	if (globalThis.recvoc) globalThis.recvoc.free(UTF8ToString(id));
});
EM_JS(void, recvocJsMic, (int on), {
	if (globalThis.recvoc) globalThis.recvoc.mic(on);
});
// Writes the next message as [int32 code][int32 size][size bytes] into buf. Returns its length, or 0.
EM_JS(int, recvocJsPoll, (byte *buf, int capacity), {
	return globalThis.recvoc ? globalThis.recvoc.poll(buf, capacity, Module.writeArrayToMemory) : 0;
});
#else
static int recvocJsMachine(int) { return 1; }
static void recvocJsGrammar(const char *, const char *) {}
static void recvocJsFree(const char *) {}
static void recvocJsMic(int) {}
static int recvocJsPoll(byte *, int) { return 0; }
#endif

namespace Gob {

int32 RecVoc::machine(bool final) {
	return recvocJsMachine(final ? 1 : 0);
}

bool RecVoc::loadGrammar(const Common::String &id, const Common::String &path) {
	// The scripts ask for "<ME>APPLI_06\GRAM\<file>"; the files are on the CD in INSTALL2/Gram.
	Common::String name = path;
	size_t slash = name.findLastOf('\\');
	if (slash != Common::String::npos)
		name = name.substr(slash + 1);

	Common::File file;
	if (!file.open(Common::Path(name))) {
		warning("RecVoc: grammar \"%s\" not found", name.c_str());
		return false;
	}
	Common::String text = file.readString(0, file.size());
	recvocJsGrammar(id.c_str(), text.c_str());
	return true;
}

void RecVoc::freeGrammar(const Common::String &id) {
	recvocJsFree(id.c_str());
}

void RecVoc::micOn() {
	_pending.clear();
	_pending.push_back(Message{104, {}});
	recvocJsMic(1);
}

void RecVoc::micOff() {
	// Results that arrive after this are dropped, as ViaVoice did.
	recvocJsMic(0);
	_pending.clear();
	_pending.push_back(Message{103, {}});
}

void RecVoc::flush() {
	_pending.clear();
}

uint32 RecVoc::poll(int32 &code, int32 &size) {
	if (_pending.empty()) {
		byte buf[2048];
		int length = recvocJsPoll(buf, sizeof(buf));
		if (length >= 8) {
			Message message;
			message.code = (int32)READ_LE_UINT32(buf);
			uint32 dataSize = MIN<uint32>(READ_LE_UINT32(buf + 4), length - 8);
			message.data = Common::Array<byte>(buf + 8, dataSize);
			_pending.push_back(message);
		}
	}
	if (_pending.empty())
		return 0;

	uint32 handle = _nextHandle++;
	if (_nextHandle == 0)
		_nextHandle = 1;
	_live[handle] = _pending.front();
	_pending.pop_front();
	code = _live[handle].code;
	size = _live[handle].data.size();
	return handle;
}

const Common::Array<byte> *RecVoc::data(uint32 handle) const {
	return _live.contains(handle) ? &_live.getVal(handle).data : nullptr;
}

void RecVoc::release(uint32 handle) {
	_live.erase(handle);
}

} // End of namespace Gob
