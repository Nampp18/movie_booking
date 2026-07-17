import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import BlurCircle from '../components/BlurCircle';
import Loading from '../components/Loading';
import { useAppContext } from '../context/Appcontext';

const TEN_MINUTES = 10 * 60;

const BankTransferPayment = () => {
  const { bookingId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { axios, getToken } = useAppContext();

  const [qrUrl, setQrUrl] = useState(location.state?.qrUrl || null);
  const [bankInfo, setBankInfo] = useState(location.state?.bankInfo || null);
  const [secondsLeft, setSecondsLeft] = useState(TEN_MINUTES);
  const [expired, setExpired] = useState(false);
  const pollRef = useRef(null);

  // If the page was opened directly (e.g. from "Pay Now" on My Bookings)
  // instead of right after creating the booking, fetch the info instead.
  useEffect(() => {
    if (!qrUrl) {
      const fetchBankInfo = async () => {
        try {
          const { data } = await axios.get(`/api/booking/bank-info/${bookingId}`);
          if (data.success) {
            setQrUrl(data.qrUrl);
            setBankInfo(data.bankInfo);
          } else {
            toast.error(data.message);
            navigate('/my-bookings');
          }
        } catch (error) {
          console.log(error);
          navigate('/my-bookings');
        }
      };
      fetchBankInfo();
    }
  }, [bookingId]);

  // Poll payment status every 4 seconds
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const { data } = await axios.get(`/api/booking/status/${bookingId}`, {
          headers: { Authorization: `Bearer ${await getToken()}` }
        });
        if (data.success && data.isPaid) {
          clearInterval(pollRef.current);
          toast.success('Thanh toán thành công!');
          navigate('/my-bookings');
        }
      } catch (error) {
        console.log(error);
      }
    };

    pollRef.current = setInterval(checkStatus, 4000);
    return () => clearInterval(pollRef.current);
  }, [bookingId]);

  // Countdown timer (matches the 10-minute seat hold on the backend)
  useEffect(() => {
    if (secondsLeft <= 0) {
      setExpired(true);
      clearInterval(pollRef.current);
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('Đã sao chép');
  };

  if (!bankInfo) {
    return <Loading />;
  }

  return (
    <div className="relative mt-20 px-4 sm:px-6 md:px-14 lg:px-24 pt-10 min-h-[70vh] mb-10 max-md:mt-15 flex flex-col items-center">
      <BlurCircle top="0" left="0" />
      <BlurCircle bottom="0" right="80vh" />

      <h1 className="text-xl sm:text-2xl font-semibold text-gray-200 mb-2">Chuyển khoản ngân hàng</h1>

      {expired ? (
        <p className="text-red-400 mt-6 text-center">
          Hết thời gian giữ vé. Vui lòng đặt lại vé để tiếp tục thanh toán.
        </p>
      ) : (
        <>
          <p className="text-primary font-medium mb-6">Còn lại: {mm}:{ss}</p>

          <div className="flex flex-col md:flex-row gap-8 items-center bg-primary/5 border border-primary/20 rounded-xl p-6 max-w-2xl w-full">
            <img src={qrUrl} alt="VietQR" className="w-56 h-56 object-contain rounded-lg bg-white p-2" />

            <div className="flex-1 text-sm text-gray-200 space-y-2 w-full">
              {bankInfo.bankName && (
                <p><span className="text-gray-400">Ngân hàng:</span> <span className="font-medium">{bankInfo.bankName}</span></p>
              )}
              <p className="flex items-center gap-2">
                <span className="text-gray-400">Số tài khoản:</span>
                <span className="font-medium">{bankInfo.accountNumber}</span>
                <button onClick={() => copyToClipboard(bankInfo.accountNumber)} className="text-xs text-primary underline cursor-pointer">Sao chép</button>
              </p>
              <p><span className="text-gray-400">Chủ tài khoản:</span> <span className="font-medium">{bankInfo.accountName}</span></p>
              <p><span className="text-gray-400">Số tiền:</span> <span className="font-medium">{bankInfo.amount.toLocaleString('vi-VN')} ₫</span></p>
              <p className="flex items-center gap-2">
                <span className="text-gray-400">Nội dung CK:</span>
                <span className="font-semibold text-primary">{bankInfo.content}</span>
                <button onClick={() => copyToClipboard(bankInfo.content)} className="text-xs text-primary underline cursor-pointer">Sao chép</button>
              </p>
              <p className="text-xs text-gray-500 mt-3">
                Vui lòng nhập đúng nội dung chuyển khoản để hệ thống tự động xác nhận. Trang sẽ tự chuyển hướng khi thanh toán được ghi nhận.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default BankTransferPayment;
