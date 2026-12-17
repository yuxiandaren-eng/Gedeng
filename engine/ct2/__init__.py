# GeDeng runtime-only CT2 adapter. See licenses/CONTENTS.md and the bundled MIT notice.
import ctypes as _ctypes
import os as _os
_folder=_os.path.dirname(_os.path.abspath(__file__))
_dir_guard=_os.add_dll_directory(_folder)
_backend=_ctypes.CDLL(_os.path.join(_folder,'dnnl.dll'))
_native=_ctypes.CDLL(_os.path.join(_folder,'ctranslate2.dll'))
from ._ext import Translator, StorageView, get_supported_compute_types
from . import models
