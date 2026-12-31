import React from "react";

const GetInTouch = ({ heading, message, email }) => {
  return (
    <>
      <h2 className="display-4 pb-3 text-center">{heading}</h2>
      <p className="lead text-center pb-3" style={{ color: '#555', maxWidth: '600px', margin: '0 auto 1.5rem' }}>
        {message},{" "}
        <a
          className="text-decoration-none fw-semibold"
          href={`mailto:${email}`}
          style={{ color: '#4484ce' }}
        >
          {email}
        </a>.
      </p>
    </>
  );
};

export default GetInTouch;
